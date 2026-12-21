/**
 * SAMPLE DATA for the "Preview sample case" mode (goal G-7.10).
 *
 * A made-up but realistic story with a gap of 3 days 4 hours, so anyone who installs FirstSeen
 * on an empty site can explore the timeline, the evidence cards and the CRA packet in one click.
 *
 * It is built with the REAL core code (`evidenceFromText`, `exploitedFromFeed`, `computeClocks`,
 * `ladderStatus`, `buildPacket`), so the preview behaves exactly like a real case. It is never
 * stored: the UI builds it in the browser and every write control is off. The times are fixed
 * example times of the made-up story, not evidence from any real system.
 */
import { computeClocks } from '../core/clocks';
import { evidenceFromText, exploitedFromFeed, ladderStatus } from '../core/ladder';
import { buildPacket, type Packet } from '../core/packet';
import type { Case, Evidence, Product } from '../core/types';
import type { CaseDetail } from './types';

const PRODUCT_KEY = 'sample';
const CVE = 'CVE-2026-99001';
/** A person confirmed awareness: 3 days 4 hours after the arguable clock (8 Dec 10:00 -> 11 Dec 14:00). */
const STARTED_AT = '2026-12-11T14:00:00.000Z';
const CORRECTIVE_AT = '2026-12-14T00:00:00.000Z';
const REVIEW = { by: 'sample-reviewer', at: '2026-12-11T15:00:00.000Z', reason: 'Sample decision' } as const;

function sampleEvidence(): Evidence[] {
  // 6 Dec: a note on an internal Confluence page names the CVE.
  const mention = evidenceFromText(
    'Mailing list digest: CVE-2026-99001 affects the libsample-codec library used in several gateways. Worth watching.',
    {
      productKey: PRODUCT_KEY,
      source: 'confluence-version',
      ref: { url: '/wiki/spaces/SAMPLE/pages/1', pageId: '1', version: 3, title: 'Sample: security watch notes' },
      observedAt: '2026-12-06T09:30:00.000Z',
      actor: 'Sample engineer',
    },
  ).evidence.filter((e) => e.kind === 'MENTIONED');

  // 5 Dec: the public catalogue lists it as exploited (a date only).
  // Checked like the rest: the story is finished, so nothing may be left waiting in it.
  const kev = { ...exploitedFromFeed({ source: 'kev', cveId: CVE, date: '2026-12-05', productKey: PRODUCT_KEY, excerpt: 'Sample Codec Buffer Overflow Vulnerability: This listing is invented. A crafted file lets an attacker run code on the gateway.' }), assessment: { decision: 'accepted' as const, ...REVIEW } };

  // 7 Dec: an internal ticket reports exploitation in the wild.
  const exploitedNote = evidenceFromText(
    'Partner report: CVE-2026-99001 is being actively exploited in the wild against gateways.',
    {
      productKey: PRODUCT_KEY,
      source: 'jira-comment',
      ref: { url: '/browse/SAMPLE-12', issueKey: 'SAMPLE-12', commentId: '10001', title: 'Sample: partner security report' },
      observedAt: '2026-12-07T16:20:00.000Z',
      actor: 'Sample engineer',
    },
  ).evidence.filter((e) => e.kind === 'EXPLOITED').map((e) => ({ ...e, assessment: { decision: 'accepted' as const, ...REVIEW } }));

  // 8 Dec: the SBOM now lists the affected component. This is the LAST of the three parts, so it starts the arguable clock.
  const affects: Evidence = {
    id: `${PRODUCT_KEY}:sbom:libsample-codec:${CVE}:AFFECTS_PRODUCT`,
    cveId: CVE,
    productKey: PRODUCT_KEY,
    kind: 'AFFECTS_PRODUCT',
    source: 'sbom',
    ref: { url: '/wiki/spaces/SAMPLE/pages/2', pageId: '2', version: 2 },
    observedAt: '2026-12-08T10:00:00.000Z',
    precision: 'instant',
    basis: 'direct',
    excerpt: 'pkg:npm/libsample-codec@2.3.1 is listed in the SBOM; OSV reports it as affected (SAMPLE-ADVISORY-1).',
    assessment: { decision: 'accepted', ...REVIEW },
  };

  return [...mention, kev, ...exploitedNote, affects].sort((a, b) => a.observedAt.localeCompare(b.observedAt) || a.id.localeCompare(b.id));
}

/** The whole sample case, shaped exactly like a stored one. */
export function sampleDetail(): CaseDetail {
  const evidence = sampleEvidence();
  const stored: Case = { cveId: CVE, productKey: PRODUCT_KEY, status: 'open', startedAt: STARTED_AT, correctiveAvailableAt: CORRECTIVE_AT };
  const product: Product = { key: PRODUCT_KEY, name: 'Sample gateway', version: '1.0', jiraProjectKeys: [], confluenceSpaceKeys: [], sbom: {} };
  const clocks = computeClocks(evidence, { startedAt: STARTED_AT, correctiveAvailableAt: CORRECTIVE_AT });
  const ladder = ladderStatus(evidence);
  return {
    id: `${PRODUCT_KEY}:${CVE}`,
    productKey: PRODUCT_KEY,
    productName: product.name,
    cveId: CVE,
    status: 'open',
    gapMs: clocks.gapMs,
    rung: ladder.rung,
    startedAt: STARTED_AT,
    archived: false,
    arguable: clocks.arguable,
    started: clocks.started,
    missing: clocks.missing,
    unreviewed: 0,
    case: stored,
    product,
    clocks,
    ladder,
    evidence,
  };
}

// ---- Two more invented cases for the browser sandbox (G-14.2): the other states a case can be in ----

/** Builds one more sample case of the same product, again with the real core code. */
function otherCase(cveId: string, component: string, listedOn: string, affectsAt: string, note?: { text: string; at: string }): CaseDetail {
  const fromNote = note
    ? evidenceFromText(note.text.replace('CVE', cveId), {
        productKey: PRODUCT_KEY,
        source: 'jira-comment',
        ref: { url: '/browse/SAMPLE-14', issueKey: 'SAMPLE-14', commentId: '10002', title: 'Sample: support ticket' },
        observedAt: note.at,
        actor: 'Sample support agent',
      }).evidence
    : [];
  const affects: Evidence = {
    id: `${PRODUCT_KEY}:sbom:${component}:${cveId}:AFFECTS_PRODUCT`,
    cveId,
    productKey: PRODUCT_KEY,
    kind: 'AFFECTS_PRODUCT',
    source: 'sbom',
    ref: { url: '/wiki/spaces/SAMPLE/pages/2', pageId: '2', version: 2 },
    observedAt: affectsAt,
    precision: 'instant',
    basis: 'direct',
    excerpt: `pkg:npm/${component}@1.4.0 is listed in the SBOM; OSV reports it as affected (SAMPLE-ADVISORY-2).`,
  };
  const evidence = [...fromNote, exploitedFromFeed({ source: 'kev', cveId, date: listedOn, productKey: PRODUCT_KEY, excerpt: 'Sample Component Improper Access Vulnerability: This listing is invented. An attacker can reach the admin page without a password.' }), affects].sort(
    (a, b) => a.observedAt.localeCompare(b.observedAt) || a.id.localeCompare(b.id),
  );
  const product: Product = sampleDetail().product;
  const clocks = computeClocks(evidence, {});
  const ladder = ladderStatus(evidence);
  return {
    id: `${PRODUCT_KEY}:${cveId}`,
    productKey: PRODUCT_KEY,
    productName: product.name,
    cveId,
    status: 'open',
    rung: ladder.rung,
    archived: false,
    arguable: clocks.arguable,
    missing: clocks.missing,
    // The same rule as the app: affects or exploited evidence that nobody has accepted or rejected.
    unreviewed: evidence.filter((e) => e.kind !== 'MENTIONED' && !e.assessment).length,
    case: { cveId, productKey: PRODUCT_KEY, status: 'open' },
    product,
    clocks,
    ladder,
    evidence,
  };
}

/** The sandbox's case list: the 3d 4h story, a clock nobody has started, and a case nobody has noticed. */
export function sampleCases(): CaseDetail[] {
  return [
    sampleDetail(),
    otherCase('CVE-2026-99002', 'libsample-tls', '2026-12-14', '2026-12-08T10:00:00.000Z', {
      text: 'A customer asks whether CVE affects the gateway.',
      at: '2026-12-15T08:45:00.000Z',
    }),
    otherCase('CVE-2026-99003', 'libsample-queue', '2026-12-16', '2026-12-08T10:00:00.000Z'),
  ];
}

/** The CRA packet for the sample case, built in the browser with the real packet code (no resolver call). */
export function samplePacket(d: CaseDetail = sampleDetail()): Packet {
  return buildPacket({
    cveId: d.cveId,
    productKey: d.productKey,
    product: { name: d.product.name, ...(d.product.version ? { version: d.product.version } : {}) },
    case: { startedAt: d.case.startedAt, correctiveAvailableAt: d.case.correctiveAvailableAt, status: d.case.status },
    evidence: d.evidence,
  });
}

/** The opening question (G-17.1): four moments of the sample story. One of them is where the evidence was complete. */
export function sampleMoments(): { at: string; text: string; right: boolean }[] {
  const d = sampleDetail();
  const first = (kind: Evidence['kind']) => d.evidence.find((e) => e.kind === kind)!.observedAt;
  return [
    { at: first('EXPLOITED'), text: 'A public list says attackers are using the flaw' },
    { at: first('MENTIONED'), text: 'An engineer writes it in your Confluence' },
    { at: first('AFFECTS_PRODUCT'), text: 'Your parts list shows the product has it' },
    { at: d.clocks.started!.at, text: 'Someone says “we know”' },
  ].map((m) => ({ ...m, right: m.at === d.clocks.arguable!.at }));
}
