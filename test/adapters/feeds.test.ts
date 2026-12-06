// Tests for src/adapters/feeds.ts (G-2.4): live data, snapshot fallback, and labelling.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { describeFeed, KEV_URL, kevEvidence, loadKev, queryOsv, type FeedHttp } from '../../src/adapters/feeds';
import { matchSbom, parseCycloneDx } from '../../src/core/sbomMatch';

const kevSnap = JSON.parse(readFileSync('data/snapshots/kev.json', 'utf8'));
const osvSnap = JSON.parse(readFileSync('data/snapshots/osv.json', 'utf8'));
const sbom = parseCycloneDx(readFileSync('test/fixtures/sbom-page-text.txt', 'utf8')).components;
const purls = sbom.map((c) => c.purl);
const CVE = 'CVE-2026-48710';

const failing: FeedHttp = { getJson: async () => { throw new Error('status 503'); }, postJson: async () => { throw new Error('status 503'); } };

describe('KEV', () => {
  it('uses the live catalogue and labels it live', async () => {
    const http: FeedHttp = { ...failing, getJson: async (url) => (url === KEV_URL ? { catalogVersion: '2026.12.09', dateReleased: '2026-12-09T17:00:00Z', vulnerabilities: [{ cveID: CVE, dateAdded: '2026-09-02' }] } : null) };
    const kev = await loadKev(http, kevSnap);
    expect(kev).toMatchObject({ source: 'live', asOf: '2026-12-09T17:00:00Z' });
    expect(describeFeed(kev)).toBe('live');
  });

  it('falls back to the snapshot when the request fails, and says why', async () => {
    const kev = await loadKev(failing, kevSnap);
    expect(kev).toMatchObject({ source: 'snapshot', asOf: '2026-12-04T19:02:31.646Z' });
    expect(kev.reason).toMatch(/failed.*503/);
    expect(describeFeed(kev)).toBe('snapshot 2026-12-04');
  });

  it('does not treat an empty or changed answer as "nothing is exploited"', async () => {
    for (const bad of [{ vulnerabilities: [] }, { html: 'maintenance' }, null, { vulnerabilities: [{ cveID: CVE, dateAdded: 'soon' }] }]) {
      const kev = await loadKev({ ...failing, getJson: async () => bad }, kevSnap);
      expect(kev.source).toBe('snapshot');
      expect(kev.reason).toMatch(/expected format/);
    }
  });

  it('fails loudly when both live data and snapshot are unusable', async () => {
    await expect(loadKev(failing, {})).rejects.toThrow(/snapshot is not usable/);
  });

  it('turns a listing into direct EXPLOITED evidence at 00:00 UTC with day precision', async () => {
    const kev = await loadKev(failing, kevSnap);
    expect(kevEvidence(kev, CVE, 'th-200')).toMatchObject({ kind: 'EXPLOITED', source: 'kev', observedAt: '2026-09-02T00:00:00.000Z', precision: 'day', basis: 'direct' });
    expect(kevEvidence(kev, 'CVE-2030-0001', 'th-200')).toBeUndefined();
    expect(kevEvidence(kev, CVE.toLowerCase(), 'th-200')).toBeDefined();
  });
});

describe('OSV', () => {
  /** A fake OSV: answers querybatch and /vulns/{id} from the saved snapshot. */
  const fakeOsv = (opts: { failVuln?: string; pageToken?: boolean } = {}): FeedHttp & { posts: number; gets: string[] } => {
    const state = { posts: 0, gets: [] as string[] };
    return {
      get posts() { return state.posts; },
      get gets() { return state.gets; },
      async postJson(_url, body) {
        state.posts += 1;
        const queries = (body as { queries: { package: { purl: string } }[] }).queries;
        return { results: queries.map((q) => {
          const r = osvSnap.results.find((x: { purl: string }) => x.purl === q.package.purl);
          return { vulns: (r?.ids ?? []).map((id: string) => ({ id })), ...(opts.pageToken && r?.ids.length ? { next_page_token: 't' } : {}) };
        }) };
      },
      async getJson(url) {
        const id = decodeURIComponent(url.split('/vulns/')[1]!);
        state.gets.push(id);
        if (id === opts.failVuln) throw new Error('status 500');
        return osvSnap.vulns[id];
      },
    };
  };

  it('live: finds the demo CVE through the SBOM, once', async () => {
    const answer = await queryOsv(fakeOsv(), osvSnap, purls);
    expect(answer).toMatchObject({ source: 'live', incomplete: [], unresolved: [], notCovered: [] });
    const { matches } = matchSbom(sbom, answer.results, (id) => answer.aliases.get(id));
    expect(matches.filter((m) => m.cveId === CVE)).toHaveLength(1);
  });

  it('live: asks about each advisory id only once', async () => {
    const http = fakeOsv();
    await queryOsv(http, osvSnap, purls);
    expect(new Set(http.gets).size).toBe(http.gets.length);
    expect(http.posts).toBe(1);
  });

  it('live: lists advisories it could not resolve instead of dropping them, and flags paged results', async () => {
    const answer = await queryOsv(fakeOsv({ failVuln: 'PYSEC-2026-161', pageToken: true }), osvSnap, purls);
    expect(answer.unresolved).toEqual(['PYSEC-2026-161']);
    expect(answer.incomplete.length).toBeGreaterThan(0);
    const { unresolved } = matchSbom(sbom, answer.results, (id) => answer.aliases.get(id));
    expect(unresolved).toContain('PYSEC-2026-161');
  });

  it('falls back to the snapshot, labelled, and finds the same CVE', async () => {
    const answer = await queryOsv(failing, osvSnap, purls);
    expect(answer).toMatchObject({ source: 'snapshot', asOf: '2026-12-04T19:02:31.646Z', notCovered: [] });
    expect(answer.reason).toMatch(/OSV request failed/);
    expect(describeFeed(answer)).toBe('snapshot 2026-12-04');
    const { matches } = matchSbom(sbom, answer.results, (id) => answer.aliases.get(id));
    expect(matches.map((m) => m.cveId)).toContain(CVE);
  });

  it('snapshot: says which purls it has no answer for, never "no advisories"', async () => {
    const answer = await queryOsv(failing, osvSnap, [...purls, 'pkg:npm/unknown@1']);
    expect(answer.notCovered).toEqual(['pkg:npm/unknown@1']);
  });

  it('a malformed live batch answer also falls back', async () => {
    const http: FeedHttp = { ...fakeOsv(), postJson: async () => ({ results: [] }) };
    expect((await queryOsv(http, osvSnap, purls)).source).toBe('snapshot');
  });

  it('fails loudly when live data and snapshot are both unusable', async () => {
    await expect(queryOsv(failing, null, purls)).rejects.toThrow(/snapshot is not usable/);
  });
});

describe('KEV description', () => {
  it('puts the catalogue name and description on the evidence as its excerpt, at most 240 characters', async () => {
    const kev = await loadKev(failing, kevSnap);
    const e = kevEvidence(kev, CVE, 'th-200')!;
    expect(e.excerpt).toMatch(/^Kludex Starlette HTTP Request\/Response Smuggling Vulnerability: /);
    expect(e.excerpt!.length).toBeLessThanOrEqual(240);
  });
});
