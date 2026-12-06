import { describe, expect, it } from 'vitest';
import { makeHandlers } from '../../src/resolvers/handlers';
import type { ScanEvent } from '../../src/scan/scanner';
import { previewDetail } from '../../src/resolvers/preview';
import { memoryKv } from '../../src/store/memoryKv';
import { saveEvidence, upsertCase } from '../../src/store/store';

const form = { key: 'th-200', name: 'Heatwise TH-200', jiraProjectKeys: 'fsdemo', confluenceSpaceKeys: 'FSDEMO', sbom: { pageId: '2' } };

function setup(admin = true) {
  const kv = memoryKv();
  const pushed: ScanEvent[] = [];
  const h = makeHandlers({ kv, isAdmin: async () => admin, pushScan: async (e) => (pushed.push(e), 'job-1'), now: () => '2026-12-12T14:00:00.000Z', viewer: { accountId: 'acc-1' } });
  return { kv, pushed, h };
}

const ID = 'th-200:CVE-2026-48710';
/** The demo story as stored data: product, case and evidence. */
async function seeded(admin = true) {
  const x = setup(admin);
  await x.h.saveProduct(form).catch(() => undefined);
  if (!admin) await saveProductDirect(x.kv);
  await upsertCase(x.kv, { cveId: 'CVE-2026-48710', productKey: 'th-200', feedSnapshot: { kev: 'snapshot 2026-12-04', osv: 'live' } });
  for (const e of previewDetail().evidence) await saveEvidence(x.kv, e);
  return x;
}
async function saveProductDirect(kv: ReturnType<typeof memoryKv>) {
  const { saveProduct } = await import('../../src/store/store');
  await saveProduct(kv, { key: 'th-200', name: 'Heatwise TH-200', jiraProjectKeys: ['FSDEMO'], confluenceSpaceKeys: ['FSDEMO'], sbom: { pageId: '2' } });
}

describe('settings and scanning', () => {
  it('an admin saves a product, which is validated and cleaned', async () => {
    const { h } = setup();
    expect(await h.saveProduct(form)).toMatchObject({ ok: true, product: { jiraProjectKeys: ['FSDEMO'] } });
    expect((await h.getProducts()).map((p) => p.key)).toEqual(['th-200']);
  });

  it('returns the problems instead of saving a bad product', async () => {
    const { h } = setup();
    const r = await h.saveProduct({ ...form, key: 'Bad Key' });
    expect(r.ok).toBe(false);
    expect(await h.getProducts()).toEqual([]);
  });

  it('a person who is not an admin can neither save settings nor start a scan', async () => {
    const { h, kv, pushed } = setup(false);
    await expect(h.saveProduct(form)).rejects.toThrow(/administrator/);
    await expect(h.startScan('th-200')).rejects.toThrow(/administrator/);
    expect(kv.data.size).toBe(0);
    expect(pushed).toEqual([]);
  });

  it('startScan resets progress, queues the first step and returns at once', async () => {
    const { h, pushed } = setup();
    await h.saveProduct(form);
    expect(await h.startScan('th-200')).toEqual({ jobId: 'job-1' });
    expect(pushed).toEqual([{ type: 'sbom', productKey: 'th-200' }]);
    expect(await h.getScanProgress('th-200')).toMatchObject({ status: 'running', phase: 'sbom' });
  });

  it('startScan refuses an unknown product or a non-string key', async () => {
    const { h, pushed } = setup();
    await expect(h.startScan('nope')).rejects.toThrow(/Unknown product/);
    await expect(h.startScan({ $ne: 1 })).rejects.toThrow(/Unknown product/);
    expect(pushed).toEqual([]);
    expect(await h.getScanProgress('nope')).toBeNull();
    expect(await h.getScanProgress(42)).toBeNull();
  });
});


describe('reading cases (G-3.1b)', () => {
  it('has an empty answer before anything is set up', async () => {
    const r = await setup().h.getCases();
    expect(r).toMatchObject({ products: [], cases: [], viewer: { isAdmin: true, accountId: 'acc-1' } });
    expect(r.disclaimer).toMatch(/not a legal determination/);
  });

  it('lists a case with its rung but no gap until awareness is started', async () => {
    const { h } = await seeded();
    const { cases } = await h.getCases();
    expect(cases).toEqual([expect.objectContaining({ id: ID, productName: 'Heatwise TH-200', rung: 'EXPLOITED', gapMs: undefined })]);
  });

  it('returns null for an unknown or malformed case id', async () => {
    const { h } = await seeded();
    expect((await h.getCase('th-200:CVE-2030-0001')).detail).toBeNull();
    expect((await h.getCase('../x')).detail).toBeNull();
    expect((await h.getCase(undefined)).detail).toBeNull();
  });
});

describe('writing decisions and dates', () => {
  it('"start awareness" records the time once and the gap appears at once', async () => {
    const { h } = await seeded();
    const first = (await h.startAwareness(ID)).detail!;
    expect(first.startedAt).toBe('2026-12-12T14:00:00.000Z');
    expect(first.gapMs).toBe(76 * 3_600_000); // arguable 9 Dec 10:00 -> started 12 Dec 14:00
    const again = (await h.startAwareness(ID)).detail!;
    expect(again.startedAt).toBe(first.startedAt);
  });

  it('rejecting evidence recomputes the clocks and ladder in the same answer', async () => {
    const { h } = await seeded();
    await h.startAwareness(ID);
    const d = (await h.getCase(ID)).detail!;
    const affects = d.evidence.find((e) => e.kind === 'AFFECTS_PRODUCT')!;
    const after = (await h.assess({ id: ID, evidenceId: affects.id, decision: 'rejected', reason: 'wrong component' })).detail!;
    expect(after.clocks.arguable).toBeUndefined();
    expect(after.clocks.missing).toContain('affects');
    expect(after.ladder.reached).not.toContain('AFFECTS_PRODUCT');
    expect(after.evidence.find((e) => e.id === affects.id)?.assessment).toEqual({ decision: 'rejected', by: 'acc-1', at: '2026-12-12T14:00:00.000Z', reason: 'wrong component' });
    // undo
    const undone = (await h.assess({ id: ID, evidenceId: affects.id, decision: 'clear' })).detail!;
    expect(undone.clocks.arguable?.at).toBe('2026-12-09T10:00:00.000Z');
  });

  it('accepting both an affects and an exploited item reaches the ASSESSED rung; the reason is optional', async () => {
    const { h } = await seeded();
    const d = (await h.getCase(ID)).detail!;
    for (const kind of ['AFFECTS_PRODUCT', 'EXPLOITED'] as const) {
      await h.assess({ id: ID, evidenceId: d.evidence.find((e) => e.kind === kind)!.id, decision: 'accepted' });
    }
    expect((await h.getCase(ID)).detail!.ladder.assessed).toBe(true);
  });

  it('refuses a bad decision, a missing item and an unknown case', async () => {
    const { h } = await seeded();
    await expect(h.assess({ id: ID, evidenceId: 'x', decision: 'maybe' })).rejects.toThrow(/Decision must be/);
    await expect(h.assess({ id: ID, evidenceId: 'nope', decision: 'accepted' })).rejects.toThrow(/no evidence/);
    await expect(h.assess({ id: 'th-200:CVE-2030-0001', evidenceId: 'x', decision: 'accepted' })).rejects.toThrow(/Unknown case/);
    await expect(h.assess({ id: ID, decision: 'accepted' })).rejects.toThrow(/Missing evidence id/);
  });

  it('sets, changes and clears the corrective-measure date, giving the 14 day deadline', async () => {
    const { h } = await seeded();
    await h.startAwareness(ID);
    const set = (await h.setCorrectiveDate({ id: ID, date: '2026-12-20' })).detail!;
    expect(set.clocks.started?.deadlines.final14).toBe('2027-01-03T00:00:00.000Z');
    expect((await h.getCase(ID)).detail!.case.correctiveAvailableAt).toBe('2026-12-20T00:00:00.000Z');
    expect((await h.setCorrectiveDate({ id: ID, date: null })).detail!.clocks.started?.deadlines.final14).toBeUndefined();
    await expect(h.setCorrectiveDate({ id: ID, date: '2026-02-31' })).rejects.toThrow(/real date/);
    await expect(h.setCorrectiveDate({ id: ID, date: 'soon' })).rejects.toThrow(/real date/);
  });

  it('every write needs an administrator and changes nothing otherwise', async () => {
    const { h, kv } = await seeded(false);
    const before = JSON.stringify([...kv.data.entries()]);
    await expect(h.startAwareness(ID)).rejects.toThrow(/administrator/);
    await expect(h.assess({ id: ID, evidenceId: 'x', decision: 'accepted' })).rejects.toThrow(/administrator/);
    await expect(h.setCorrectiveDate({ id: ID, date: '2026-12-20' })).rejects.toThrow(/administrator/);
    expect(JSON.stringify([...kv.data.entries()])).toBe(before);
    expect((await h.getCases()).viewer.isAdmin).toBe(false); // reading still works
  });
});

describe('the packet', () => {
  it('builds the 16 fields from stored data, with absolute links only for an atlassian.net site', async () => {
    const { h } = await seeded();
    await h.startAwareness(ID);
    const p = (await h.getPacket({ id: ID, siteUrl: 'https://one-atlas-ilft.atlassian.net' }))!;
    expect(p.fields).toHaveLength(16);
    expect(p.fields.find((f) => f.id === 'awareness')!.value).toContain('Started: 2026-12-12 14:00 UTC');
    expect(p.appendix).toContain('https://one-atlas-ilft.atlassian.net/wiki/spaces/FSDEMO/pages/2');
    expect(p.appendix).toMatch(/KEV: snapshot 2026-12-04/);
    const evil = (await h.getPacket({ id: ID, siteUrl: 'https://evil.example.com' }))!;
    expect(evil.appendix).not.toContain('evil.example.com');
    expect(await h.getPacket({ id: 'th-200:CVE-2030-0001' })).toBeNull();
  });
});
