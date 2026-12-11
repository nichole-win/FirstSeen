/**
 * Confluence adapter (goals G-2.3a and G-2.3b): finds pages that mention CVE ids and
 * dates each mention by the FIRST page version that contained it (the version's
 * `createdAt`, from Confluence).
 *
 * All HTTP goes through the injected `ConfluenceClient` (the Forge one is forgeConfluence.ts).
 * Search finds candidate pages; `cve.ts` confirms ids in the real text.
 *
 * How a page is dated:
 *  1. List every version (follows paging).
 *  2. For each version we need, fetch the body once and keep its "facts": which ids it
 *     mentions and which of them have exploitation wording. Facts are cached forever
 *     (a version never changes), so a second scan fetches nothing.
 *  3. `findFirstVersion` (firstVersion.ts) picks the first version for every fact:
 *     exact for pages with up to 20 versions, a quick search above that (basis `inferred`).
 *  4. One more read of each chosen version builds the evidence with a real excerpt.
 * Comments on pages are not covered (SPEC: pages only).
 */
import { extractIds, storageToText } from '../core/cve';
import { findFirstVersion, type VersionInfo } from '../core/firstVersion';
import { evidenceFromText, findExploitationSignals } from '../core/ladder';
import { normalizeSourceTime } from '../core/time';
import type { Evidence } from '../core/types';

export interface ConfluenceClient {
  /** GET /wiki/rest/api/search?cql=... */
  searchPages(cql: string, cursor?: string): Promise<{ results: { id: string; title: string }[]; nextCursor?: string }>;
  /** GET /wiki/api/v2/pages/{id}/versions */
  listVersions(pageId: string, cursor?: string): Promise<{ versions: { number: number; createdAt: string }[]; nextCursor?: string }>;
  /** GET /wiki/api/v2/pages/{id}?version=N&body-format=storage (the storage-format body). */
  getVersionBody(pageId: string, version: number): Promise<string>;
}

/** Permanent store of per-version facts. */
export interface FactsCache {
  get(pageId: string, version: number): Promise<string[] | undefined>;
  set(pageId: string, version: number, facts: string[]): Promise<void>;
}

// --- Search ---

const SPACE_KEY = /^[A-Za-z][A-Za-z0-9]{1,254}$/;
/** Confluence splits ids at hyphens, so the bare word finds every page that has one. */
export const SEARCH_WORDS = ['CVE', 'EUVD'] as const;

export function buildCql(spaceKey: string, word: (typeof SEARCH_WORDS)[number]): string {
  if (!SPACE_KEY.test(spaceKey)) throw new Error(`invalid Confluence space key: "${spaceKey}"`);
  return `space = "${spaceKey}" AND type = page AND text ~ "${word}"`;
}

export async function searchPage(client: ConfluenceClient, spaceKey: string, word: (typeof SEARCH_WORDS)[number], cursor?: string) {
  return client.searchPages(buildCql(spaceKey, word), cursor);
}

// --- Versions and facts ---

const PAGE_ID = /^\d{1,20}$/;

/** Every version of a page, oldest first, following paging. */
export async function listAllVersions(client: ConfluenceClient, pageId: string): Promise<VersionInfo[]> {
  if (!PAGE_ID.test(pageId)) throw new Error(`invalid Confluence page id: "${pageId}"`);
  const byNumber = new Map<number, VersionInfo>();
  let cursor: string | undefined;
  do {
    const page = await client.listVersions(pageId, cursor);
    for (const v of page.versions) byNumber.set(v.number, { number: v.number, createdAt: normalizeSourceTime(v.createdAt) });
    cursor = page.nextCursor;
  } while (cursor);
  return [...byNumber.values()].sort((a, b) => a.number - b.number);
}

/** What a body says, as strings: `MENTIONED:<id>` and `EXPLOITED:<id>` (ids as written, upper case). */
function factsOf(storageBody: string): string[] {
  const text = storageToText(storageBody);
  const mentions = extractIds(text);
  const facts = new Set(mentions.map((m) => `MENTIONED:${m.id}`));
  for (const s of findExploitationSignals(text, mentions)) facts.add(`EXPLOITED:${s.mention.id}`);
  return [...facts].sort();
}

export interface PageScan {
  evidence: Evidence[];
  /** EUVD ids that could not be mapped to a CVE. */
  unresolved: string[];
  /** Old versions actually fetched / answered from the cache. */
  fetches: number;
  cacheHits: number;
  /** Things the user should know, such as "dated by a quick search". */
  notes: string[];
}

/** All evidence for one page, dated by the first version that has each fact. */
export async function evidenceFromPage(
  client: ConfluenceClient,
  pageId: string,
  productKey: string,
  options: { cache?: FactsCache; resolveAlias?: (euvdId: string) => string | undefined; /** The page title from the search hit, kept as a readable source name. */ title?: string } = {},
): Promise<PageScan> {
  const versions = await listAllVersions(client, pageId);
  const stats = { fetches: 0, cacheHits: 0 };
  const notes: string[] = [];
  if (versions.length === 0) return { evidence: [], unresolved: [], ...stats, notes };

  /** Facts of one version: from the cache, or fetched once and stored. */
  const seen = new Map<number, string[]>(); // this run only, so stats count real store hits
  const facts = async (version: number): Promise<string[]> => {
    const again = seen.get(version);
    if (again) return again;
    const found = await factsFromStoreOrBody(version);
    seen.set(version, found);
    return found;
  };
  const factsFromStoreOrBody = async (version: number): Promise<string[]> => {
    const cached = await options.cache?.get(pageId, version);
    if (cached) {
      stats.cacheHits += 1;
      return cached;
    }
    const computed = factsOf(await client.getVersionBody(pageId, version));
    stats.fetches += 1;
    await options.cache?.set(pageId, version, computed);
    return computed;
  };

  // Which facts exist? Few versions: look at all (each is needed anyway). Many: the newest.
  const linearLimit = 20;
  const wanted = new Set<string>();
  const toRead = versions.length <= linearLimit ? versions : [versions[versions.length - 1]!];
  for (const v of toRead) for (const f of await facts(v.number)) wanted.add(f);

  // First version for each fact. Answers come from the facts above, so these cost nothing.
  const first = new Map<string, { version: VersionInfo; inferred: boolean }>();
  for (const fact of wanted) {
    const r = await findFirstVersion({ versions, contains: async (n) => (await facts(n)).includes(fact) }, { linearLimit });
    if (r.status === 'found' && r.version) first.set(fact, { version: r.version, inferred: r.basis === 'inferred' });
    else notes.push(`could not date ${fact}: ${r.label}`);
  }
  if ([...first.values()].some((f) => f.inferred)) notes.push('long page: dated by a quick search ("present continuously since"); run a full scan to be exact');

  // Build the evidence from the chosen versions, which gives real excerpts.
  const evidence: Evidence[] = [];
  const unresolved: string[] = [];
  const chosen = new Map<number, VersionInfo>();
  for (const { version } of first.values()) chosen.set(version.number, version);
  for (const version of [...chosen.values()].sort((a, b) => a.number - b.number)) {
    const body = await client.getVersionBody(pageId, version.number);
    const scan = evidenceFromText(
      storageToText(body),
      {
        productKey,
        source: 'confluence-version',
        ref: { url: `/wiki/pages/viewpage.action?pageId=${pageId}&pageVersion=${version.number}`, pageId, version: version.number },
        observedAt: version.createdAt,
      },
      options.resolveAlias,
    );
    for (const u of scan.unresolved) if (!unresolved.includes(u)) unresolved.push(u);
    // Keep an item only if THIS is the first version that has its fact.
    for (const e of scan.evidence) {
      const raw = [...first.entries()].filter(([fact, f]) => f.version.number === version.number && fact.startsWith(`${e.kind === 'EXPLOITED' ? 'EXPLOITED' : 'MENTIONED'}:`));
      const rawIds = raw.map(([fact]) => fact.split(':')[1]!);
      const matches = rawIds.some((id) => id === e.cveId || options.resolveAlias?.(id)?.toUpperCase() === e.cveId);
      const inferred = raw.some(([, f]) => f.inferred);
      if (matches) evidence.push(inferred ? { ...e, basis: 'inferred' } : e);
    }
  }
  // An id can appear both as a CVE and through an EUVD alias: keep one item per id.
  const unique = [...new Map(evidence.map((e) => [e.id, e])).values()];
  const title = options.title?.replace(/\s+/g, ' ').trim().slice(0, 120);
  const named = title ? unique.map((e) => ({ ...e, ref: { ...e.ref, title } })) : unique;
  return { evidence: named, unresolved, ...stats, notes };
}
