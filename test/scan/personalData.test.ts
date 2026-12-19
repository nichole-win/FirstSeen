import { describe, expect, it } from 'vitest';
import { sampleDetail } from '../../src/resolvers/sample';
import { restrictEvidence } from '../../src/core/visibility';
import { runPersonalDataReport } from '../../src/scan/personalData';
import { memoryKv } from '../../src/store/memoryKv';
import { keys, listEvidence, saveEvidence, upsertCase } from '../../src/store/store';

const CVE = 'CVE-2026-99001';
const NOW = '2027-01-04T00:00:00.000Z';
const base = sampleDetail().evidence.find((e) => e.kind === 'AFFECTS_PRODUCT')!;

async function setup() {
  const kv = memoryKv();
  await saveEvidence(kv, { ...base, id: 'a', actor: 'Ann Author', actorId: 'ann', assessment: { decision: 'accepted', by: 'bo', at: '2026-12-11T15:00:00.000Z', reason: 'ok' } });
  await saveEvidence(kv, { ...base, id: 'b', actor: 'No Id', assessment: undefined });
  await upsertCase(kv, { cveId: CVE, productKey: 'sample', submissions: { ew24: { at: '2026-12-12T00:00:00.000Z', by: 'cy' } } });
  return kv;
}

describe('weekly personal data report', () => {
  it('reports each stored account once, and drops names that have no account id', async () => {
    const kv = await setup();
    const sent: { accountId: string; updatedAt: string }[] = [];
    const r = await runPersonalDataReport({ kv, now: () => NOW, report: async (a) => { sent.push(...a); return []; } });
    expect(sent.map((a) => a.accountId).sort()).toEqual(['ann', 'bo', 'cy']);
    expect(sent.every((a) => a.updatedAt === NOW)).toBe(true);
    expect(r).toEqual({ reported: 3, erased: 0, refreshed: 0, unnamed: 1 });
    expect((await listEvidence(kv, CVE)).find((e) => e.id === 'b')).not.toHaveProperty('actor');
  });
  it('keeps the first-seen time of an account between runs', async () => {
    const kv = await setup();
    await runPersonalDataReport({ kv, now: () => NOW, report: async () => [] });
    const sent: { updatedAt: string }[] = [];
    await runPersonalDataReport({ kv, now: () => '2027-01-11T00:00:00.000Z', report: async (a) => { sent.push(...a); return []; } });
    expect(sent.every((a) => a.updatedAt === NOW)).toBe(true);
  });
  it('erases the name and id of a closed account everywhere, keeping the decision and the time', async () => {
    const kv = await setup();
    await runPersonalDataReport({ kv, now: () => NOW, report: async () => [{ accountId: 'ann', status: 'closed' }, { accountId: 'bo', status: 'closed' }, { accountId: 'cy', status: 'closed' }] });
    const a = (await listEvidence(kv, CVE)).find((e) => e.id === 'a')!;
    expect(a).not.toHaveProperty('actor');
    expect(a).not.toHaveProperty('actorId');
    expect(a.assessment).toMatchObject({ decision: 'accepted', by: 'erased', at: '2026-12-11T15:00:00.000Z' });
    expect((await kv.get<{ submissions: { ew24: { by: string } } }>(keys.case('sample', CVE)))!.submissions.ew24.by).toBe('erased');
    expect([...kv.data.keys()].filter((k) => k.startsWith('account:'))).toEqual([]);
  });
  it('drops only the stale name when an account was updated', async () => {
    const kv = await setup();
    const r = await runPersonalDataReport({ kv, now: () => NOW, report: async () => [{ accountId: 'ann', status: 'updated' }] });
    const a = (await listEvidence(kv, CVE)).find((e) => e.id === 'a')!;
    expect(a).not.toHaveProperty('actor');
    expect(a.actorId).toBe('ann');
    expect(r.refreshed).toBe(1);
  });
  it('never shows the account id to someone who cannot open the source', () => {
    const d = sampleDetail();
    const hidden = restrictEvidence([{ ...base, ref: { ...base.ref, issueKey: 'X-1' }, actorId: 'ann' }], { issueKeys: new Set(), pageIds: new Set() });
    expect(JSON.stringify(hidden)).not.toContain('ann"');
    expect(d.evidence.length).toBeGreaterThan(0);
  });
});
