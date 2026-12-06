import { describe, expect, it } from 'vitest';
import { makeHandlers } from '../../src/resolvers/handlers';
import type { ScanEvent } from '../../src/scan/scanner';
import { memoryKv } from '../../src/store/memoryKv';

const form = { key: 'th-200', name: 'Heatwise TH-200', jiraProjectKeys: 'fsdemo', confluenceSpaceKeys: 'FSDEMO', sbom: { pageId: '2' } };

function setup(admin = true) {
  const kv = memoryKv();
  const pushed: ScanEvent[] = [];
  const h = makeHandlers({ kv, isAdmin: async () => admin, pushScan: async (e) => (pushed.push(e), 'job-1') });
  return { kv, pushed, h };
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
