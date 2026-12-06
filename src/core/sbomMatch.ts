/**
 * From an SBOM to "this CVE affects our product" evidence (SPEC 2.5, goal G-1.5).
 *
 *   CycloneDX text --parseCycloneDx--> components (purls)
 *   purls --buildOsvQueries / parseOsvBatch--> advisory ids per purl   (the caller does the HTTP)
 *   advisory ids + aliases --matchSbom--> matches: one per CVE and purl
 *   matches --affectsEvidence--> AFFECTS_PRODUCT evidence
 *
 * Pure code: no Forge, no network. OSV is asked about an exact package version
 * (purl with `@version`), so any advisory it returns already applies to that version.
 * OSV's batch answer holds advisory ids only (GHSA, PYSEC, ...), so the caller looks up
 * each id's `aliases` and passes them in as `aliasesOf`. A CVE is never guessed.
 */
import { parseUtcIso } from './time';
import { evidenceId } from './ladder';
import type { Evidence, EvidenceRef } from './types';

// ---------------------------------------------------------------------------
// CycloneDX
// ---------------------------------------------------------------------------

export interface SbomComponent {
  name: string;
  version?: string;
  purl: string;
}

export interface ParsedSbom {
  components: SbomComponent[];
  /** Components that could not be matched, with the reason (shown to the user). */
  skipped: { name: string; reason: 'no purl' | 'not a purl' }[];
  /** Set when no CycloneDX document was found in the text. */
  error?: string;
}

/**
 * All top-level `{...}` blocks in the text that parse as JSON. Walks the characters
 * so that braces inside strings (`"}"`) do not end a block early.
 */
function* jsonObjects(text: string): Generator<unknown> {
  for (let start = text.indexOf('{'); start !== -1; start = text.indexOf('{', start + 1)) {
    let depth = 0;
    let inString = false;
    for (let i = start; i < text.length; i++) {
      const ch = text[i];
      if (inString) {
        if (ch === '\\') i += 1; // skip the escaped character
        else if (ch === '"') inString = false;
      } else if (ch === '"') inString = true;
      else if (ch === '{') depth += 1;
      else if (ch === '}' && --depth === 0) {
        try {
          yield JSON.parse(text.slice(start, i + 1));
        } catch {
          /* not JSON: try the next "{" */
        }
        break;
      }
    }
  }
}

interface RawComponent {
  name?: unknown;
  version?: unknown;
  purl?: unknown;
  components?: unknown;
}

/** Read the CycloneDX document out of page text (prose around it is fine). */
export function parseCycloneDx(text: string): ParsedSbom {
  let bom: { components?: unknown } | undefined;
  for (const candidate of jsonObjects(text)) {
    if ((candidate as { bomFormat?: unknown } | null)?.bomFormat === 'CycloneDX') {
      bom = candidate as { components?: unknown };
      break;
    }
  }
  if (!bom) return { components: [], skipped: [], ...(text.trim() ? { error: 'no CycloneDX document found' } : {}) };

  const components: SbomComponent[] = [];
  const skipped: ParsedSbom['skipped'] = [];
  const seen = new Set<string>();
  // CycloneDX allows components inside components, so walk the whole tree.
  const walk = (list: unknown): void => {
    if (!Array.isArray(list)) return;
    for (const raw of list as RawComponent[]) {
      const name = typeof raw?.name === 'string' ? raw.name : '(unnamed)';
      const purl = typeof raw?.purl === 'string' ? raw.purl.trim() : '';
      if (!purl) skipped.push({ name, reason: 'no purl' });
      else if (!purl.startsWith('pkg:')) skipped.push({ name, reason: 'not a purl' });
      else if (!seen.has(purl)) {
        seen.add(purl);
        components.push({ name, purl, ...(typeof raw.version === 'string' ? { version: raw.version } : {}) });
      }
      walk(raw?.components);
    }
  };
  walk(bom.components);
  return { components, skipped };
}

/** Does this SBOM text list exactly this purl? (The `contains` check for firstVersion.) */
export function sbomContainsPurl(text: string, purl: string): boolean {
  return parseCycloneDx(text).components.some((c) => c.purl === purl);
}

// ---------------------------------------------------------------------------
// OSV request and response
// ---------------------------------------------------------------------------

export interface OsvQueryBody {
  queries: { package: { purl: string } }[];
}

/** `POST /v1/querybatch` bodies, at most `size` queries each (OSV allows 1000). */
export function buildOsvQueries(purls: string[], size = 1000): OsvQueryBody[] {
  const bodies: OsvQueryBody[] = [];
  for (let i = 0; i < purls.length; i += size) {
    bodies.push({ queries: purls.slice(i, i + size).map((purl) => ({ package: { purl } })) });
  }
  return bodies;
}

export interface OsvPurlResult {
  purl: string;
  /** Advisory ids (GHSA-..., PYSEC-..., sometimes CVE-...). */
  ids: string[];
}

/** Pair a `querybatch` answer with the purls that were asked, by position. */
export function parseOsvBatch(
  purls: string[],
  response: { results?: { vulns?: { id: string }[]; next_page_token?: string }[] },
): { results: OsvPurlResult[]; incomplete: string[] } {
  const raw = response.results ?? [];
  if (raw.length !== purls.length) {
    throw new Error(`OSV answered ${raw.length} results for ${purls.length} questions`);
  }
  const incomplete: string[] = [];
  const results = purls.map((purl, i) => {
    // A page token means OSV has more advisories than it sent: the list is not complete.
    if (raw[i]?.next_page_token) incomplete.push(purl);
    return { purl, ids: (raw[i]?.vulns ?? []).map((v) => v.id) };
  });
  return { results, incomplete };
}

// ---------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------

const CVE_ID = /^CVE-\d{4}-\d{4,7}$/i;

export interface SbomMatch {
  cveId: string;
  purl: string;
  /** Every advisory id OSV used for this CVE on this component. */
  advisoryIds: string[];
}

/**
 * Turn OSV advisory ids into CVE matches. `aliasesOf(id)` returns the aliases of an
 * advisory (from `GET /v1/vulns/{id}`) or undefined when they are not known; such ids are
 * listed in `unresolved`. One match per CVE and purl, however many advisory ids named it.
 */
export function matchSbom(
  components: SbomComponent[],
  osv: OsvPurlResult[],
  aliasesOf: (advisoryId: string) => string[] | undefined,
): { matches: SbomMatch[]; unresolved: string[] } {
  const inSbom = new Set(components.map((c) => c.purl));
  const found = new Map<string, SbomMatch>();
  const unresolved: string[] = [];

  for (const { purl, ids } of osv) {
    if (!inSbom.has(purl)) continue; // an answer for something this SBOM does not list
    for (const id of ids) {
      const aliases = aliasesOf(id);
      if (aliases === undefined && !CVE_ID.test(id)) {
        if (!unresolved.includes(id)) unresolved.push(id);
        continue;
      }
      const cves = [id, ...(aliases ?? [])].filter((x) => CVE_ID.test(x)).map((x) => x.toUpperCase());
      for (const cveId of new Set(cves)) {
        const key = `${cveId}|${purl}`;
        const match = found.get(key) ?? { cveId, purl, advisoryIds: [] };
        if (!match.advisoryIds.includes(id)) match.advisoryIds.push(id);
        found.set(key, match);
      }
    }
  }
  return { matches: [...found.values()], unresolved };
}

// ---------------------------------------------------------------------------
// Evidence
// ---------------------------------------------------------------------------

export interface SbomEvidenceSource {
  productKey: string;
  /** The SBOM page version (or other source) the component was first listed in. */
  ref: EvidenceRef;
  /** UTC ISO `createdAt` of that SBOM version: the source system's time (never "now"). */
  observedAt: string;
  actor?: string;
}

/**
 * AFFECTS_PRODUCT evidence for one CVE. Dated by the SBOM version's real timestamp,
 * even when that is before anyone knew of the CVE: the arguable clock takes the max of
 * the three parts (clocks.ts), so this date cannot start it alone.
 */
export function affectsEvidence(cveId: string, matches: SbomMatch[], src: SbomEvidenceSource): Evidence {
  parseUtcIso(src.observedAt, 'observedAt');
  const mine = matches.filter((m) => m.cveId === cveId);
  if (mine.length === 0) throw new Error(`no match for ${cveId}`);

  const purls = mine.map((m) => m.purl).join(', ');
  const advisories = [...new Set(mine.flatMap((m) => m.advisoryIds))].join(', ');
  let excerpt = `${purls} is listed in the SBOM; OSV reports it as affected (${advisories}).`;
  if (excerpt.length > 240) excerpt = `${excerpt.slice(0, 239)}…`;

  return {
    id: evidenceId({ productKey: src.productKey, source: 'sbom', ref: src.ref, cveId, kind: 'AFFECTS_PRODUCT' }),
    cveId,
    productKey: src.productKey,
    kind: 'AFFECTS_PRODUCT',
    source: 'sbom',
    ref: src.ref,
    observedAt: src.observedAt,
    precision: 'instant',
    ...(src.actor ? { actor: src.actor } : {}),
    excerpt,
    basis: 'direct',
  };
}
