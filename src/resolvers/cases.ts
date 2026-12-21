/**
 * Reading cases for the UI (goal G-3.1b): case list and case detail, computed from stored
 * evidence with the real clock and ladder code. Pure functions over a KvStore.
 *
 * `listEvidence` is eventually consistent, so a handler that has just written something
 * passes it in `overrides` and it replaces the listed copy with the same id.
 */
import { computeClocks } from '../core/clocks';
import { ladderStatus } from '../core/ladder';
import type { Case, Evidence } from '../core/types';
import { alertRecordKey, alertSettingsKey, type AlertRecord, type AlertSettings } from '../store/alertRecords';
import type { KvStore } from '../store/kv';
import { getCase, getProduct, listCases, listEvidence, listProducts } from '../store/store';
import type { CaseDetail, CaseSummary } from './types';

export const caseId = (c: Pick<Case, 'productKey' | 'cveId'>) => `${c.productKey}:${c.cveId}`;

/** Split `<productKey>:<cveId>`; undefined if it is not that shape. */
export function parseCaseId(id: unknown): { productKey: string; cveId: string } | undefined {
  const m = typeof id === 'string' ? /^([a-z0-9][a-z0-9-]{0,39}):(CVE-\d{4}-\d{4,7})$/.exec(id) : null;
  return m ? { productKey: m[1]!, cveId: m[2]! } : undefined;
}

/** Stored evidence with `overrides` (just-written copies) swapped in by id. */
async function evidenceFor(kv: KvStore, c: Case, overrides: Evidence[]): Promise<Evidence[]> {
  const listed = await listEvidence(kv, c.cveId, c.productKey);
  const byId = new Map(listed.map((e) => [e.id, e]));
  for (const o of overrides) if (o.cveId === c.cveId && o.productKey === c.productKey) byId.set(o.id, o);
  return [...byId.values()].sort((a, b) => a.observedAt.localeCompare(b.observedAt) || a.id.localeCompare(b.id));
}

/** The detail of one case, or null if it does not exist. `current` is a just-written copy of the case. */
export async function loadDetail(kv: KvStore, id: unknown, overrides: Evidence[] = [], current?: Case): Promise<CaseDetail | null> {
  const parsed = parseCaseId(id);
  if (!parsed) return null;
  const stored = current ?? (await getCase(kv, parsed.productKey, parsed.cveId));
  const product = await getProduct(kv, parsed.productKey);
  if (!stored || !product) return null;
  const [evidence, alert, alerts] = await Promise.all([
    evidenceFor(kv, stored, overrides),
    kv.get<AlertRecord>(alertRecordKey(stored.productKey, stored.cveId)),
    kv.get<AlertSettings>(alertSettingsKey(stored.productKey)),
  ]);
  const clocks = computeClocks(evidence, { startedAt: stored.startedAt, correctiveAvailableAt: stored.correctiveAvailableAt });
  const ladder = ladderStatus(evidence);
  return {
    id: caseId(stored),
    productKey: stored.productKey,
    productName: product.name,
    cveId: stored.cveId,
    status: stored.status,
    gapMs: clocks.gapMs,
    rung: ladder.rung,
    startedAt: stored.startedAt,
    archived: stored.archived === true,
    submissions: stored.submissions,
    arguable: clocks.arguable,
    started: clocks.started,
    missing: clocks.missing,
    unreviewed: evidence.filter((e) => (e.kind === 'AFFECTS_PRODUCT' || e.kind === 'EXPLOITED') && !e.assessment).length,
    ...(alert?.issueKey ? { alertIssue: alert.issueKey } : {}),
    alertsOn: !!alerts,
    case: stored,
    product,
    clocks,
    ladder,
    evidence,
  };
}

/** All cases with their gap, newest CVE first within each product. */
export async function loadCases(kv: KvStore): Promise<{ products: Awaited<ReturnType<typeof listProducts>>; cases: CaseSummary[] }> {
  const products = await listProducts(kv);
  const cases: CaseSummary[] = [];
  for (const c of await listCases(kv)) {
    const d = await loadDetail(kv, caseId(c));
    if (d) {
      const { case: _c, product: _p, clocks: _k, ladder: _l, evidence: _e, alertsOn: _a, ...summary } = d;
      cases.push(summary);
    }
  }
  // Biggest gap first (the finding that matters), then cases without a gap.
  cases.sort((a, b) => (b.gapMs ?? -Infinity) - (a.gapMs ?? -Infinity) || a.id.localeCompare(b.id));
  return { products, cases };
}
