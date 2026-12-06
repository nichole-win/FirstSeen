import { describe, expect, it } from 'vitest';
import { previewDetail } from '../../src/resolvers/preview';
import { memoryKv } from '../../src/store/memoryKv';
import { assessEvidence, getCase, keys, listCases, listEvidence, listProducts, saveEvidence, saveProduct, upsertCase } from '../../src/store/store';
import type { Product } from '../../src/core/types';

const CVE = 'CVE-2026-48710';
const items = previewDetail().evidence;

describe('evidence', () => {
  it('upserts: saving the same item twice leaves one record', async () => {
    const kv = memoryKv();
    await saveEvidence(kv, items[0]!);
    await saveEvidence(kv, items[0]!);
    expect(await listEvidence(kv, CVE)).toHaveLength(1);
    expect([...kv.data.keys()][0]).toBe(`evidence:${CVE}:${items[0]!.id}`);
  });

  it('lists oldest first, only for the CVE and product asked', async () => {
    const kv = memoryKv();
    for (const e of [...items].reverse()) await saveEvidence(kv, e);
    await saveEvidence(kv, { ...items[0]!, id: 'x', cveId: 'CVE-2030-0001' });
    await saveEvidence(kv, { ...items[0]!, id: 'y', productKey: 'other' });
    const all = await listEvidence(kv, CVE);
    expect(all.map((e) => e.observedAt)).toEqual([...all.map((e) => e.observedAt)].sort());
    expect(await listEvidence(kv, CVE, 'th-200')).toHaveLength(items.length);
    expect(await listEvidence(kv, 'CVE-2030-0001')).toHaveLength(1);
  });

  it('follows cursors past one page', async () => {
    const kv = memoryKv();
    for (let i = 0; i < 250; i++) await saveEvidence(kv, { ...items[0]!, id: `e${String(i).padStart(3, '0')}` });
    expect(await listEvidence(kv, CVE)).toHaveLength(250);
  });

  it('a rescan keeps a person\'s decision, but a new decision replaces it', async () => {
    const kv = memoryKv();
    const e = items[0]!;
    await saveEvidence(kv, e);
    const decision = { decision: 'rejected' as const, by: 'Manager', at: '2026-12-13T08:00:00.000Z', reason: 'unrelated' };
    await assessEvidence(kv, CVE, e.id, decision);
    const rescanned = await saveEvidence(kv, { ...e, excerpt: 'changed' });
    expect(rescanned).toMatchObject({ excerpt: 'changed', assessment: decision });
    const newer = { ...decision, decision: 'accepted' as const };
    expect((await saveEvidence(kv, { ...e, assessment: newer })).assessment).toEqual(newer);
  });

  it('assessing a missing item throws', async () => {
    await expect(assessEvidence(memoryKv(), CVE, 'nope', { decision: 'accepted', by: 'a', at: '2026-12-13T08:00:00.000Z', reason: 'r' })).rejects.toThrow(/no evidence/);
  });

  it('refuses keys that are not safe, naming the problem', async () => {
    expect(() => keys.evidence('CVE-1', 'x')).toThrow(/invalid CVE/);
    expect(() => keys.case('bad key/..', CVE)).toThrow(/invalid product key/);
    expect(() => keys.case('a'.repeat(101), CVE)).toThrow(/invalid product key/);
  });
});

describe('cases', () => {
  it('creates an open case and keeps earlier fields on later updates', async () => {
    const kv = memoryKv();
    expect(await upsertCase(kv, { cveId: CVE, productKey: 'th-200', feedSnapshot: { kev: 'live', osv: 'live' } })).toMatchObject({ status: 'open' });
    await upsertCase(kv, { cveId: CVE, productKey: 'th-200', startedAt: '2026-12-12T14:00:00.000Z' });
    const c = await upsertCase(kv, { cveId: CVE, productKey: 'th-200', feedSnapshot: undefined, status: 'reported-ew' });
    expect(c).toEqual({ cveId: CVE, productKey: 'th-200', startedAt: '2026-12-12T14:00:00.000Z', status: 'reported-ew', feedSnapshot: { kev: 'live', osv: 'live' } });
    expect(await getCase(kv, 'th-200', CVE)).toEqual(c);
    expect(await getCase(kv, 'th-200', 'CVE-2030-0001')).toBeUndefined();
  });

  it('lists cases, optionally for one product', async () => {
    const kv = memoryKv();
    await upsertCase(kv, { cveId: CVE, productKey: 'b' });
    await upsertCase(kv, { cveId: 'CVE-2026-0001', productKey: 'a' });
    expect((await listCases(kv)).map((c) => c.productKey)).toEqual(['a', 'b']);
    expect(await listCases(kv, 'b')).toHaveLength(1);
  });
});

describe('products', () => {
  const p: Product = { key: 'th-200', name: 'Heatwise TH-200', jiraProjectKeys: ['FSDEMO'], confluenceSpaceKeys: ['FSDEMO'], sbom: { pageId: '2' } };
  it('saves, replaces and lists', async () => {
    const kv = memoryKv();
    await saveProduct(kv, p);
    await saveProduct(kv, { ...p, name: 'Renamed' });
    expect((await listProducts(kv)).map((x) => x.name)).toEqual(['Renamed']);
  });
});
