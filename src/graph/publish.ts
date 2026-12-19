/**
 * Publishes a short summary of each case to Atlassian's Teamwork Graph (goal G-15.1), so people
 * can find "when did our clock start for CVE-X" from Atlassian search and Rovo.
 *
 * Only the CVE id, the product name and the two clock times are sent. Never an excerpt, issue
 * key or page title: everyone in the workspace can search these summaries, and some sources are
 * restricted. Nothing is sent until an administrator connects the connector.
 *
 * Pure apart from the injected `kv` and `send`; the Forge wiring is in ./forge.ts.
 */
import { DISCLAIMER } from '../core/packet';
import { loadCases, loadDetail } from '../resolvers/cases';
import type { CaseDetail } from '../resolvers/types';
import type { KvStore } from '../store/kv';

const CONNECTION_KEY = 'graph:connection';
/** The most objects one Teamwork Graph request accepts. */
const BATCH = 100;

export const rememberConnection = (kv: KvStore, connectionId: string) => kv.set(CONNECTION_KEY, { connectionId });

/** Forget only the connection that was removed, not a newer one. */
export async function forgetConnection(kv: KvStore, connectionId: string): Promise<void> {
  const stored = await kv.get<{ connectionId: string }>(CONNECTION_KEY);
  if (stored?.connectionId === connectionId) await kv.set(CONNECTION_KEY, { connectionId: '' });
}

export interface PublishDeps {
  kv: KvStore;
  /** Grows with every publish, so the graph keeps the newest version. */
  sequence: number;
  /** Absolute link to a case in the app. */
  caseUrl(caseId: string): string;
  send(objects: Record<string, unknown>[], connectionId: string): Promise<void>;
}

const when = (iso?: string) => (iso ? `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC` : 'not started');

function toDocument(d: CaseDetail, deps: PublishDeps): Record<string, unknown> {
  // Dates come from the sources (hard rule 3): the first and the latest evidence.
  const times = d.evidence.map((e) => e.observedAt).sort();
  const title = `${d.cveId} in ${d.productName}: reporting clocks`;
  const text =
    `${d.cveId} in ${d.productName}. Arguable clock (when evidence suggests it could have been known): ${when(d.clocks.arguable?.at)}. ` +
    `Started clock (when a person confirmed awareness): ${when(d.clocks.started?.at)}. Open FirstSeen for the evidence. ${DISCLAIMER}`;
  return {
    schemaVersion: '1.0',
    id: d.id.replace(':', '_'),
    updateSequenceNumber: deps.sequence,
    displayName: title,
    url: deps.caseUrl(d.id),
    createdAt: times[0],
    lastUpdatedAt: times[times.length - 1],
    permissions: [{ accessControls: [{ principals: [{ type: 'ATLASSIAN_WORKSPACE' }] }] }],
    'atlassian:document': { type: { category: 'DOCUMENT' }, content: { mimeType: 'text/plain', text } },
  };
}

/** Sends every open case (of one product, or all). Returns how many were sent. */
export async function publishCases(deps: PublishDeps, productKey?: string): Promise<number> {
  const connectionId = (await deps.kv.get<{ connectionId: string }>(CONNECTION_KEY))?.connectionId;
  if (!connectionId) return 0;
  const { cases } = await loadCases(deps.kv);
  const documents: Record<string, unknown>[] = [];
  for (const c of cases) {
    if (c.archived || (productKey && c.productKey !== productKey)) continue;
    const detail = await loadDetail(deps.kv, c.id);
    if (detail && detail.evidence.length > 0) documents.push(toDocument(detail, deps));
  }
  for (let i = 0; i < documents.length; i += BATCH) await deps.send(documents.slice(i, i + BATCH), connectionId);
  return documents.length;
}
