/**
 * PREVIEW DATA (goal G-3.1a): the demo story as evidence, so the UI can be seen
 * working before storage is wired. It is replaced by live storage in G-3.1b.
 *
 * The evidence is NOT typed in by hand where the real code can produce it: the
 * mention and the exploitation note go through `evidenceFromText`, and the KEV entry
 * through `exploitedFromFeed`. Only the SBOM match is written out, because its
 * builder (`sbomMatch.ts`) arrives in G-1.5. Times are the story's example times.
 */
import { computeClocks } from '../core/clocks';
import { evidenceFromText, exploitedFromFeed, ladderStatus } from '../core/ladder';
import type { Evidence } from '../core/types';
import type { CaseDetail, CaseResponse, CasesResponse } from './types';

/** Shown on every screen (CLAUDE.md rule 6): wording is "evidence suggests" and "arguable". */
export const DISCLAIMER =
  'Evidence suggests when your organisation may have had the information; "arguable" is not a legal determination and not legal advice. ' +
  'The "started" clock is when a person confirmed awareness in FirstSeen.';

const PRODUCT_KEY = 'th-200';
const CVE = 'CVE-2026-48710';
const CASE_ID = `${PRODUCT_KEY}:${CVE}`;

/** The moment a person confirmed awareness: 3 days 4 hours after the arguable clock. */
const STARTED_AT = '2026-12-12T14:00:00.000Z';

function previewEvidence(): Evidence[] {
  // Day 3: a note in the product's Confluence page names the CVE.
  const mention = evidenceFromText(
    'Mailing list digest: CVE-2026-48710 affects the libcoilsync library used in several sensor gateways. Worth watching.',
    {
      productKey: PRODUCT_KEY,
      source: 'confluence-version',
      ref: { url: '/wiki/spaces/FSDEMO/pages/1', pageId: '1', version: 3 },
      observedAt: '2026-12-08T09:30:00.000Z',
      actor: 'Engineer',
    },
  ).evidence;

  // Day 4: the SBOM now lists the affected component for this product.
  const affects: Evidence = {
    id: `${PRODUCT_KEY}:sbom:libcoilsync:${CVE}:AFFECTS_PRODUCT`,
    cveId: CVE,
    productKey: PRODUCT_KEY,
    kind: 'AFFECTS_PRODUCT',
    source: 'sbom',
    ref: { url: '/wiki/spaces/FSDEMO/pages/2', pageId: '2', version: 2 },
    observedAt: '2026-12-09T10:00:00.000Z',
    precision: 'instant',
    basis: 'direct',
    excerpt: 'pkg:npm/libcoilsync@2.3.1 is in the TH-200 backend SBOM (version in range).',
  };

  // Public feed: the catalogue lists the CVE as exploited, with a date only.
  const kev = exploitedFromFeed({ source: 'kev', cveId: CVE, date: '2026-12-07', productKey: PRODUCT_KEY });

  // Day 7: an internal note reports exploitation in the wild.
  const exploitedNote = evidenceFromText(
    'Partner report: CVE-2026-48710 is being actively exploited in the wild against sensor gateways.',
    {
      productKey: PRODUCT_KEY,
      source: 'confluence-version',
      ref: { url: '/wiki/spaces/FSDEMO/pages/1', pageId: '1', version: 7 },
      observedAt: '2026-12-12T09:00:00.000Z',
      actor: 'Engineer',
    },
  ).evidence.filter((e) => e.kind === 'EXPLOITED');

  return [...mention, affects, kev, ...exploitedNote];
}

/** The one preview case, with the clocks and ladder computed by the real core code. */
export function previewDetail(): CaseDetail {
  const evidence = previewEvidence();
  const clocks = computeClocks(evidence, { startedAt: STARTED_AT });
  const ladder = ladderStatus(evidence);
  return {
    id: CASE_ID,
    company: 'Brindlewarm Thermal',
    productName: 'Heatwise TH-200',
    cveId: CVE,
    gapMs: clocks.gapMs,
    rung: ladder.rung,
    clocks,
    ladder,
    evidence: [...evidence].sort((a, b) => a.observedAt.localeCompare(b.observedAt)),
  };
}

export function previewCases(): CasesResponse {
  const { clocks, ladder, evidence, ...summary } = previewDetail();
  void clocks; void ladder; void evidence;
  return { fixture: true, disclaimer: DISCLAIMER, cases: [summary] };
}

export function previewCase(id: string): CaseResponse {
  const detail = previewDetail();
  return { fixture: true, disclaimer: DISCLAIMER, detail: detail.id === id ? detail : null };
}
