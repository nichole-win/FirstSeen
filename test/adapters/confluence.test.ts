// Tests for src/adapters/confluence.ts (G-2.3a/b) with a fake client and storage-format bodies.
import { describe, expect, it } from 'vitest';
import { buildCql, evidenceFromPage, listAllVersions, searchPage, type ConfluenceClient, type FactsCache } from '../../src/adapters/confluence';
import { memoryKv } from '../../src/store/memoryKv';
import { kvFactsCache } from '../../src/store/versionCache';

const CVE = 'CVE-2026-48710';
const para = (t: string) => `<p>${t}</p>`;

/** A page whose version n has body bodies[n-1]; version n was saved on Dec n. */
function client(bodies: string[], opts: { pageSize?: number } = {}): ConfluenceClient & { fetched: number[] } {
  const fetched: number[] = [];
  const size = opts.pageSize ?? 100;
  const all = bodies.map((_, i) => ({ number: i + 1, createdAt: `2026-12-${String(i + 1).padStart(2, '0')}T09:00:00.000Z` }));
  return {
    fetched,
    async searchPages(cql, cursor) {
      const from = cursor ? Number(cursor) : 0;
      return { results: [{ id: String(100 + from), title: cql }], nextCursor: from < 1 ? String(from + 1) : undefined };
    },
    async listVersions(_id, cursor) {
      const from = cursor ? Number(cursor) : 0;
      return { versions: all.slice(from, from + size), nextCursor: from + size < all.length ? String(from + size) : undefined };
    },
    async getVersionBody(_id, version) {
      fetched.push(version);
      return bodies[version - 1] ?? '';
    },
  };
}
const summary = (r: { evidence: { cveId: string; kind: string; observedAt: string; ref: { version?: number }; basis: string }[] }) =>
  r.evidence.map((e) => `${e.cveId}:${e.kind}@v${e.ref.version}:${e.observedAt.slice(0, 10)}:${e.basis}`).sort();

describe('search', () => {
  it('builds one CQL per space and word, and rejects odd keys', () => {
    expect(buildCql('FSDEMO', 'CVE')).toBe('space = "FSDEMO" AND type = page AND text ~ "CVE"');
    expect(() => buildCql('X" OR space = "Y', 'CVE')).toThrow(/invalid Confluence space key/);
  });
  it('hands back the cursor so a scan can resume', async () => {
    const c = client([]);
    const first = await searchPage(c, 'FSDEMO', 'CVE');
    expect(first.nextCursor).toBe('1');
    expect((await searchPage(c, 'FSDEMO', 'CVE', first.nextCursor)).nextCursor).toBeUndefined();
  });
});

describe('listAllVersions', () => {
  it('follows paging, sorts and normalises times', async () => {
    const v = await listAllVersions(client(['', '', '', '', ''], { pageSize: 2 }), '1');
    expect(v.map((x) => x.number)).toEqual([1, 2, 3, 4, 5]);
    expect(v[0]!.createdAt).toBe('2026-12-01T09:00:00.000Z');
  });
  it('rejects a page id that is not a number', async () => {
    await expect(listAllVersions(client([]), '1/../2')).rejects.toThrow(/invalid Confluence page id/);
  });
});

describe('dating a page by its first version', () => {
  // The seeded notes page: mention on day 3, exploitation wording on day 7.
  const notes = [
    para('Notes'), para('Notes'),
    para(`Mailing list digest: ${CVE} affects a library we use. Worth watching.`),
    para(`Mailing list digest: ${CVE} affects a library we use. Worth watching.`),
    para(`Mailing list digest: ${CVE} affects a library we use.`),
    para(`Still looking at ${CVE}.`),
    para(`Partner report: ${CVE} is being actively exploited in the wild.`),
    para(`Partner report: ${CVE} is being actively exploited in the wild.`),
  ];

  it('keeps the page title given by the search as a readable source name', async () => {
    const r = await evidenceFromPage(client(notes), '1', 'th-200', { title: 'Weekly security notes' });
    expect(r.evidence.every((e) => e.ref.title === 'Weekly security notes')).toBe(true);
  });

  it('dates the mention at v3 and the exploitation at v7, by the versions\' own times', async () => {
    const r = await evidenceFromPage(client(notes), '1', 'th-200');
    expect(summary(r)).toEqual([`${CVE}:EXPLOITED@v7:2026-12-07:inferred`, `${CVE}:MENTIONED@v3:2026-12-03:direct`]);
    const mention = r.evidence.find((e) => e.kind === 'MENTIONED')!;
    expect(mention).toMatchObject({ source: 'confluence-version', ref: { pageId: '1', version: 3, url: '/wiki/pages/viewpage.action?pageId=1&pageVersion=3' } });
    expect(mention.excerpt).toContain('Mailing list digest');
    expect(r.notes).toEqual([]);
  });

  it('is exact when the id was added, removed and added again (earliest wins)', async () => {
    const flapping = [para('a'), para(CVE), para(CVE), para('removed'), para('removed'), para(`back: ${CVE}`)];
    expect(summary(await evidenceFromPage(client(flapping), '1', 'th-200'))).toEqual([`${CVE}:MENTIONED@v2:2026-12-02:direct`]);
  });

  it('finds an id that was removed before the newest version', async () => {
    const removed = [para(CVE), para('gone')];
    expect(summary(await evidenceFromPage(client(removed), '1', 'th-200'))).toEqual([`${CVE}:MENTIONED@v1:2026-12-01:direct`]);
  });

  it('does not match look-alikes or the bare word CVE', async () => {
    const r = await evidenceFromPage(client([para('CVE-2026-48710000 and CVE the word')]), '1', 'th-200');
    expect(r.evidence).toEqual([]);
  });

  it('long pages use the quick search, say so, and label the result inferred', async () => {
    const long = [...Array(12).fill(para('x')), ...Array(12).fill(para(CVE))];
    const c = client(long);
    const r = await evidenceFromPage(c, '1', 'th-200');
    expect(summary(r)).toEqual([`${CVE}:MENTIONED@v13:2026-12-13:inferred`]);
    expect(r.notes.join(' ')).toMatch(/quick search/);
    expect(new Set(c.fetched).size).toBeLessThan(long.length); // far fewer than all 24
  });

  it('maps EUVD ids through the alias resolver and lists the ones it cannot map', async () => {
    const r = await evidenceFromPage(client([para('EUVD-2026-5555 and EUVD-2026-6666')]), '1', 'th-200', );
    expect(r.evidence).toEqual([]);
    const r2 = await evidenceFromPage(client([para('EUVD-2026-5555 and EUVD-2026-6666')]), '1', 'th-200', { resolveAlias: (id) => (id === 'EUVD-2026-5555' ? CVE : undefined) });
    expect(summary(r2)).toEqual([`${CVE}:MENTIONED@v1:2026-12-01:direct`]);
    expect(r2.unresolved).toEqual(['EUVD-2026-6666']);
  });

  it('an empty page gives nothing', async () => {
    expect((await evidenceFromPage(client([]), '1', 'th-200')).evidence).toEqual([]);
  });
});

describe('cache', () => {
  const bodies = [para('x'), para(CVE), para(CVE)];

  it('a second scan fetches only the final excerpt read, no old versions for facts', async () => {
    const kv = memoryKv();
    const cache = kvFactsCache(kv);
    const first = client(bodies);
    const r1 = await evidenceFromPage(first, '1', 'th-200', { cache });
    expect(r1).toMatchObject({ fetches: 3, cacheHits: 0 });
    expect([...kv.data.keys()]).toEqual(['cache:version:1:1', 'cache:version:1:2', 'cache:version:1:3']);

    const second = client(bodies);
    const r2 = await evidenceFromPage(second, '1', 'th-200', { cache });
    expect(r2).toMatchObject({ fetches: 0 });
    expect(r2.cacheHits).toBeGreaterThan(0);
    expect(second.fetched).toEqual([2]); // only the one version the evidence is built from
    expect(summary(r2)).toEqual(summary(r1));
  });

  it('passes fetch errors up instead of guessing', async () => {
    const broken: ConfluenceClient = { ...client(bodies), getVersionBody: async () => { throw new Error('Confluence page body failed with status 429'); } };
    await expect(evidenceFromPage(broken, '1', 'th-200')).rejects.toThrow(/429/);
  });

  it('the KV cache rejects a bad page id', async () => {
    const cache: FactsCache = kvFactsCache(memoryKv());
    await expect(cache.get('../x', 1)).rejects.toThrow(/invalid page id/);
  });
});
