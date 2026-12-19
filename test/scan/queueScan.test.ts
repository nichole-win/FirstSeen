import { describe, expect, it } from 'vitest';
import { isStalled, STALLED_AFTER_MS } from '../../src/core/scanStalled';
import { getProgress, queueScan } from '../../src/scan/scanner';
import { saveProduct } from '../../src/store/store';
import { memoryKv } from '../../src/store/memoryKv';

const product = { key: 'th-200', name: 'TH-200', jiraProjectKeys: ['ABC'], confluenceSpaceKeys: [], sbom: {} };
const kvWithProduct = async () => { const kv = memoryKv(); await saveProduct(kv, product); return kv; };

describe('queueScan', () => {
  it('queues the first step and records when the scan was last heard from', async () => {
    const kv = await kvWithProduct();
    await expect(queueScan(kv, 'th-200', async (e) => e.type)).resolves.toBe('sbom');
    const p = await getProgress(kv, 'th-200');
    expect(p?.status).toBe('running');
    expect(Date.parse(p!.updatedAt!)).not.toBeNaN();
  });
  it('does not leave the product "scanning" when the queue refuses the event', async () => {
    const kv = await kvWithProduct();
    await expect(queueScan(kv, 'th-200', async () => { throw new Error('400 Bad Request'); })).rejects.toThrow('400');
    const p = await getProgress(kv, 'th-200');
    expect(p?.status).toBe('failed');
    expect(p?.errors.join(' ')).toMatch(/could not be started/);
  });
});

describe('isStalled', () => {
  const now = Date.parse('2026-12-19T12:00:00Z');
  const at = (msAgo: number) => new Date(now - msAgo).toISOString();
  it('is false for a scan heard from recently, or one that has ended', () => {
    expect(isStalled({ status: 'running', updatedAt: at(60_000) }, now)).toBe(false);
    expect(isStalled({ status: 'done', updatedAt: at(STALLED_AFTER_MS * 2) }, now)).toBe(false);
  });
  it('is true for a silent scan, and for an old record with no time at all', () => {
    expect(isStalled({ status: 'running', updatedAt: at(STALLED_AFTER_MS + 1) }, now)).toBe(true);
    expect(isStalled({ status: 'running' }, now)).toBe(true);
  });
});
