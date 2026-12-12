// Daily watchdog (G-8.3): a CVE we already track enters KEV, so the case opens or refreshes.
import { describe, expect, it } from 'vitest';
import type { FeedHttp } from '../../src/adapters/feeds';
import type { Evidence } from '../../src/core/types';
import { runWatchdog } from '../../src/scan/watchdog';
import { memoryKv } from '../../src/store/memoryKv';
import { assessEvidence, getCase, listCases, listEvidence, saveEvidence, saveProduct } from '../../src/store/store';

const CVE = 'CVE-2026-50001';
const kevDoc = (ids: [string, string][]) => ({ catalogVersion: 'v', dateReleased: '2026-12-12', vulnerabilities: ids.map(([cveID, dateAdded]) => ({ cveID, dateAdded })) });
/** A tiny snapshot that is usable but lists nothing we track. */
const snapshot = { fetchedAt: '2026-12-01T00:00:00Z', vulnerabilities: [{ cveID: 'CVE-2020-0001', dateAdded: '2026-01-01' }] };
const http = (doc: unknown | 'down'): FeedHttp => ({
  async getJson() { if (doc === 'down') throw new Error('status 503'); return doc; },
  async postJson() { throw new Error('unused'); },
});
const mention = (cveId = CVE, productKey = 'th-200'): Evidence => ({
  id: `jira-issue-${productKey}-${cveId}`, cveId, productKey, kind: 'MENTIONED', source: 'jira-issue', ref: { url: '/browse/FSDEMO-5', issueKey: 'FSDEMO-5' },
  observedAt: '2026-12-08T10:00:00.000Z', precision: 'instant', basis: 'direct', excerpt: `${cveId} noted`,
});
async function setup(evidence: Evidence[] = [mention()]) {
  const kv = memoryKv();
  await saveProduct(kv, { key: 'th-200', name: 'Heatwise TH-200', jiraProjectKeys: ['FSDEMO'], confluenceSpaceKeys: [], sbom: {} });
  for (const e of evidence) await saveEvidence(kv, e);
  return kv;
}

describe('watchdog', () => {
  it('does nothing for a tracked CVE that is not in KEV', async () => {
    const kv = await setup();
    const r = await runWatchdog({ kv, http: http(kevDoc([['CVE-2020-0001', '2026-01-01']])), snapshots: { kev: snapshot } });
    expect(r).toMatchObject({ checked: 1, newlyListed: [], casesOpened: 0, casesRefreshed: 0 });
    expect(await listCases(kv)).toEqual([]);
  });

  it('the day a tracked CVE enters KEV: stores KEV evidence dated by KEV and opens the case', async () => {
    const kv = await setup();
    await runWatchdog({ kv, http: http(kevDoc([])), snapshots: { kev: snapshot } }).catch(() => undefined); // yesterday: not listed
    const r = await runWatchdog({ kv, http: http(kevDoc([[CVE, '2026-12-12']])), snapshots: { kev: snapshot } });
    expect(r.newlyListed).toEqual([{ productKey: 'th-200', cveId: CVE, dateAdded: '2026-12-12' }]);
    expect(r.casesOpened).toBe(1);
    const kevEv = (await listEvidence(kv, CVE)).find((e) => e.source === 'kev')!;
    expect(kevEv).toMatchObject({ kind: 'EXPLOITED', observedAt: '2026-12-12T00:00:00.000Z', precision: 'day' }); // KEV's date, not "now"
    expect(await getCase(kv, 'th-200', CVE)).toMatchObject({ status: 'open', feedSnapshot: { kev: 'live' } });
  });

  it('is idempotent: a second run the same day changes nothing', async () => {
    const kv = await setup();
    const deps = { kv, http: http(kevDoc([[CVE, '2026-12-12']])), snapshots: { kev: snapshot } };
    await runWatchdog(deps);
    const before = JSON.stringify([...kv.data.entries()]);
    const again = await runWatchdog(deps);
    expect(again).toMatchObject({ newlyListed: [], casesOpened: 0, casesRefreshed: 0 });
    expect(JSON.stringify([...kv.data.entries()])).toBe(before);
  });

  it('falls back to the snapshot when the live feed is down, and says so on the case', async () => {
    const kv = await setup();
    const snap = { ...snapshot, vulnerabilities: [...snapshot.vulnerabilities, { cveID: CVE, dateAdded: '2026-12-05' }] };
    const r = await runWatchdog({ kv, http: http('down'), snapshots: { kev: snap } });
    expect(r.kev).toBe('snapshot 2026-12-01');
    expect((await getCase(kv, 'th-200', CVE))?.feedSnapshot?.kev).toBe('snapshot 2026-12-01');
  });

  it('refreshes the label of an existing case when KEV comes back live, keeping the decision and the started clock', async () => {
    const kv = await setup();
    const snap = { ...snapshot, vulnerabilities: [{ cveID: CVE, dateAdded: '2026-12-05' }] };
    await runWatchdog({ kv, http: http('down'), snapshots: { kev: snap } });
    const ev = (await listEvidence(kv, CVE)).find((e) => e.source === 'kev')!;
    await assessEvidence(kv, CVE, ev.id, { decision: 'accepted', by: 'a', at: '2026-12-06T00:00:00.000Z', reason: 'ok' });
    await saveEvidence(kv, ev); // a rescan re-saves it: the decision must survive
    const { upsertCase } = await import('../../src/store/store');
    await upsertCase(kv, { cveId: CVE, productKey: 'th-200', startedAt: '2026-12-09T08:00:00.000Z' });
    const r = await runWatchdog({ kv, http: http(kevDoc([[CVE, '2026-12-05']])), snapshots: { kev: snap } });
    expect(r).toMatchObject({ newlyListed: [], casesRefreshed: 1 });
    expect(await getCase(kv, 'th-200', CVE)).toMatchObject({ startedAt: '2026-12-09T08:00:00.000Z', feedSnapshot: { kev: 'live' } });
    expect((await listEvidence(kv, CVE)).find((e) => e.source === 'kev')?.assessment?.decision).toBe('accepted');
  });

  it('ignores a CVE in KEV that nobody has mentioned or matched', async () => {
    const kv = await setup();
    const r = await runWatchdog({ kv, http: http(kevDoc([['CVE-2031-1111', '2026-12-12']])), snapshots: { kev: snapshot } });
    expect(r.newlyListed).toEqual([]);
    expect(await listEvidence(kv, 'CVE-2031-1111')).toEqual([]);
  });

  it('follows each product separately', async () => {
    const kv = await setup([mention(CVE, 'th-200'), mention(CVE, 'th-300')]);
    const r = await runWatchdog({ kv, http: http(kevDoc([[CVE, '2026-12-12']])), snapshots: { kev: snapshot } });
    expect(r.newlyListed.map((n) => n.productKey).sort()).toEqual(['th-200', 'th-300']);
  });

  it('queues one rescan per product (the OSV re-check) only when asked', async () => {
    const kv = await setup();
    const queued: string[] = [];
    const deps = { kv, http: http(kevDoc([])), snapshots: { kev: snapshot } };
    expect((await runWatchdog(deps)).rescans).toBe(0);
    const r = await runWatchdog({ ...deps, rescan: async (k) => void queued.push(k) });
    expect(queued).toEqual(['th-200']);
    expect(r.rescans).toBe(1);
  });
});
