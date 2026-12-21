// Live Confluence trigger (G-18.2): a page event becomes evidence, or a scan for a parts list.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ConfluenceClient } from '../../src/adapters/confluence';
import { handlePageEvent, type LivePageDeps } from '../../src/scan/livePage';
import { progressKey } from '../../src/scan/scanner';
import { memoryKv } from '../../src/store/memoryKv';
import { getCase, listEvidence, saveProduct } from '../../src/store/store';

const kevSnap = JSON.parse(readFileSync('data/snapshots/kev.json', 'utf8'));
const CVE = 'CVE-2026-48710'; // in the bundled KEV snapshot
const NOW = Date.parse('2026-12-20T12:00:00.000Z');

async function setup(body = `<p>We should look at ${CVE}.</p>`) {
  const kv = memoryKv();
  const scans: string[] = [];
  const told: string[] = [];
  const reads: string[] = [];
  const confluence: ConfluenceClient = {
    async searchPages() { return { results: [] }; },
    async listVersions(id) { reads.push(id); return { versions: [{ number: 1, createdAt: '2026-12-20T11:59:00.000Z' }] }; },
    async getVersionBody() { return body; },
  };
  const deps: LivePageDeps = {
    kv, confluence, snapshots: { kev: kevSnap }, now: () => NOW,
    http: { async getJson() { return kevSnap; }, async postJson() { throw new Error('not used'); } },
    rescan: async (k) => void scans.push(k),
    onCase: async (id) => void told.push(id),
  };
  await saveProduct(kv, { key: 'gw', name: 'Gateway', jiraProjectKeys: [], confluenceSpaceKeys: ['Docs'], sbom: { pageId: '500' } });
  return { kv, deps, scans, told, reads };
}
const page = (id: string, space = 'DOCS', type = 'page') => ({ content: { id, type, title: 'Notes', space: { key: space } } });

describe('handlePageEvent', () => {
  it('turns a page in a watched space into evidence dated by the page, and a case', async () => {
    const { kv, deps, told, scans } = await setup();
    expect(await handlePageEvent(deps, page('7'))).toMatchObject({ products: ['gw'], cases: 1, rescans: 0 });
    const e = (await listEvidence(kv, CVE, 'gw')).find((x) => x.source === 'confluence-version')!;
    expect(e.observedAt).toBe('2026-12-20T11:59:00.000Z');
    expect(e.ref.title).toBe('Notes');
    expect(await getCase(kv, 'gw', CVE)).toBeDefined();
    expect(told).toEqual([`gw:${CVE}`]);
    expect(scans).toEqual([]);
  });

  it('queues a scan when the parts list changed, unless one is running', async () => {
    const { kv, deps, scans } = await setup();
    await handlePageEvent(deps, page('500', 'ELSEWHERE')); // the parts list may live in any space
    expect(scans).toEqual(['gw']);
    await kv.set(progressKey('gw'), { status: 'running', updatedAt: '2026-12-20T11:59:30.000Z' });
    await handlePageEvent(deps, page('500'));
    expect(scans).toEqual(['gw']);
    await kv.set(progressKey('gw'), { status: 'running', updatedAt: '2026-12-20T10:00:00.000Z' }); // lost
    await handlePageEvent(deps, page('500'));
    expect(scans).toEqual(['gw', 'gw']);
  });

  it('does not read pages in other spaces, other content, or odd payloads', async () => {
    const { deps, reads } = await setup();
    for (const e of [page('7', 'OTHER'), page('7', 'DOCS', 'blogpost'), page('7/../8'), {}, undefined]) {
      expect(await handlePageEvent(deps, e)).toEqual({ products: [], evidence: 0, cases: 0, rescans: 0 });
    }
    expect(reads).toEqual([]);
  });

  it('a page without any CVE changes nothing', async () => {
    const { deps, told } = await setup('<p>Lunch menu</p>');
    expect(await handlePageEvent(deps, page('7'))).toMatchObject({ evidence: 0, cases: 0 });
    expect(told).toEqual([]);
  });
});
