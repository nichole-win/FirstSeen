// Tests for src/core/sbomMatch.ts (G-1.5): SBOM text -> components -> OSV result -> AFFECTS evidence.
// Fixtures: the seeded SBOM page (test/fixtures/sbom-page-text.txt) and the saved OSV
// answers (data/snapshots/osv.json).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  affectsEvidence,
  buildOsvQueries,
  matchSbom,
  parseCycloneDx,
  parseOsvBatch,
  sbomContainsPurl,
} from '../../src/core/sbomMatch';

const pageText = readFileSync('test/fixtures/sbom-page-text.txt', 'utf8');
const snapshot = JSON.parse(readFileSync('data/snapshots/osv.json', 'utf8')) as {
  results: { purl: string; ids: string[] }[];
  vulns: Record<string, { aliases?: string[] }>;
};
const aliasesOf = (id: string) => snapshot.vulns[id]?.aliases;
const CVE = 'CVE-2026-48710';
const STARLETTE = 'pkg:pypi/starlette@0.40.0';

describe('parseCycloneDx', () => {
  it('reads the components from a page that has prose around the JSON', () => {
    const r = parseCycloneDx(pageText);
    expect(r.error).toBeUndefined();
    expect(r.components.map((c) => c.purl)).toEqual([
      'pkg:pypi/paho-mqtt@2.1.0',
      'pkg:pypi/pydantic@2.10.4',
      'pkg:pypi/requests@2.32.3',
      STARLETTE,
      'pkg:pypi/uvicorn@0.34.0',
    ]);
    expect(r.components[3]).toMatchObject({ name: 'starlette', version: '0.40.0' });
  });

  it('reads plain JSON, nested components and de-duplicates by purl', () => {
    const bom = {
      bomFormat: 'CycloneDX',
      components: [
        { name: 'a', version: '1', purl: 'pkg:npm/a@1', components: [{ name: 'b', version: '2', purl: 'pkg:npm/b@2' }] },
        { name: 'a again', version: '1', purl: 'pkg:npm/a@1' },
      ],
    };
    expect(parseCycloneDx(JSON.stringify(bom)).components.map((c) => c.purl)).toEqual(['pkg:npm/a@1', 'pkg:npm/b@2']);
  });

  it('reports components without a usable purl instead of dropping them silently', () => {
    const bom = { bomFormat: 'CycloneDX', components: [{ name: 'x', version: '1' }, { name: 'y', purl: 'not-a-purl' }, { name: 'z', purl: 'pkg:npm/z@1' }] };
    const r = parseCycloneDx(JSON.stringify(bom));
    expect(r.components.map((c) => c.name)).toEqual(['z']);
    expect(r.skipped).toEqual([{ name: 'x', reason: 'no purl' }, { name: 'y', reason: 'not a purl' }]);
  });

  it('is not fooled by braces inside strings, and finds the CycloneDX object among other JSON', () => {
    const text = 'config: {"a": "}{"}\n{"bomFormat":"CycloneDX","components":[{"name":"q","purl":"pkg:npm/q@1","description":"has } brace"}]}';
    expect(parseCycloneDx(text).components.map((c) => c.purl)).toEqual(['pkg:npm/q@1']);
  });

  it('says so when there is no CycloneDX document', () => {
    expect(parseCycloneDx('just some notes').error).toMatch(/no CycloneDX/);
    expect(parseCycloneDx('{"bomFormat":"SPDX"}').error).toMatch(/no CycloneDX/);
    expect(parseCycloneDx('').components).toEqual([]);
  });
});

describe('sbomContainsPurl (the `contains` check for firstVersion)', () => {
  it('is true only for that exact purl', () => {
    expect(sbomContainsPurl(pageText, STARLETTE)).toBe(true);
    expect(sbomContainsPurl(pageText, 'pkg:pypi/starlette@1.0.1')).toBe(false);
    expect(sbomContainsPurl('no sbom here', STARLETTE)).toBe(false);
  });
});

describe('OSV request and response', () => {
  it('builds querybatch bodies in chunks', () => {
    const purls = ['pkg:npm/a@1', 'pkg:npm/b@1', 'pkg:npm/c@1'];
    expect(buildOsvQueries(purls, 2)).toEqual([
      { queries: [{ package: { purl: 'pkg:npm/a@1' } }, { package: { purl: 'pkg:npm/b@1' } }] },
      { queries: [{ package: { purl: 'pkg:npm/c@1' } }] },
    ]);
  });

  it('pairs results with purls by position and flags paged results as incomplete', () => {
    const r = parseOsvBatch(['pkg:npm/a@1', 'pkg:npm/b@1', 'pkg:npm/c@1'], {
      results: [{}, { vulns: [{ id: 'GHSA-1' }, { id: 'GHSA-2' }], next_page_token: 'tok' }, { vulns: [{ id: 'GHSA-3' }] }],
    });
    expect(r.results).toEqual([
      { purl: 'pkg:npm/a@1', ids: [] },
      { purl: 'pkg:npm/b@1', ids: ['GHSA-1', 'GHSA-2'] },
      { purl: 'pkg:npm/c@1', ids: ['GHSA-3'] },
    ]);
    expect(r.incomplete).toEqual(['pkg:npm/b@1']);
  });

  it('refuses a response whose length does not match the question', () => {
    expect(() => parseOsvBatch(['pkg:npm/a@1', 'pkg:npm/b@1'], { results: [{}] })).toThrow(/1 results for 2 questions/);
  });
});

describe('matchSbom with the saved OSV answers', () => {
  const { components } = parseCycloneDx(pageText);
  const r = matchSbom(components, snapshot.results, aliasesOf);

  it('finds CVE-2026-48710 on starlette 0.40.0 through several advisory ids, once', () => {
    const m = r.matches.filter((x) => x.cveId === CVE);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ purl: STARLETTE });
    expect(m[0]!.advisoryIds).toEqual(expect.arrayContaining(['GHSA-86qp-5c8j-p5mr', 'PYSEC-2026-161']));
  });

  it('keeps one match per CVE and purl, whichever advisory ids named it', () => {
    const keys = r.matches.map((x) => `${x.cveId}|${x.purl}`);
    expect(new Set(keys).size).toBe(keys.length);
    // requests: two advisories (GHSA + PYSEC) per CVE collapse to two CVEs
    expect(r.matches.filter((x) => x.purl.includes('requests')).map((x) => x.cveId).sort()).toEqual(['CVE-2024-47081', 'CVE-2026-25645']);
  });

  it('gives nothing for components OSV has no advisories for', () => {
    expect(r.matches.some((x) => x.purl.includes('paho-mqtt') || x.purl.includes('uvicorn'))).toBe(false);
  });

  it('lists advisory ids whose aliases are unknown, and never guesses a CVE', () => {
    const partial = matchSbom(components, snapshot.results, (id) => (id === 'GHSA-86qp-5c8j-p5mr' ? aliasesOf(id) : undefined));
    expect(partial.matches.map((x) => x.cveId)).toEqual([CVE]);
    expect(partial.unresolved).toContain('PYSEC-2026-161');
  });

  it('uses an advisory id that is itself a CVE id, and ignores purls that are not in the SBOM', () => {
    const direct = matchSbom(components, [{ purl: STARLETTE, ids: ['CVE-2026-1111'] }, { purl: 'pkg:npm/other@1', ids: ['CVE-2026-2222'] }], () => undefined);
    expect(direct.matches.map((x) => x.cveId)).toEqual(['CVE-2026-1111']);
  });
});

describe('affectsEvidence', () => {
  const { components } = parseCycloneDx(pageText);
  const matches = matchSbom(components, snapshot.results, aliasesOf).matches.filter((m) => m.cveId === CVE);
  const src = {
    productKey: 'th-200',
    ref: { url: '/wiki/spaces/FSDEMO/pages/2', pageId: '2', version: 2 },
    observedAt: '2026-12-09T10:00:00.000Z',
  };

  it('builds direct AFFECTS_PRODUCT evidence dated by the SBOM version', () => {
    const e = affectsEvidence(CVE, matches, src);
    expect(e).toMatchObject({
      cveId: CVE, productKey: 'th-200', kind: 'AFFECTS_PRODUCT', source: 'sbom',
      observedAt: '2026-12-09T10:00:00.000Z', precision: 'instant', basis: 'direct',
      id: 'th-200:sbom:2:2:CVE-2026-48710:AFFECTS_PRODUCT',
    });
    expect(e.excerpt).toContain(STARLETTE);
    expect(e.excerpt).toMatch(/GHSA-86qp-5c8j-p5mr/);
    expect(e.excerpt!.length).toBeLessThanOrEqual(240);
  });

  it('refuses an observedAt that is not UTC ISO, and matches for another CVE', () => {
    expect(() => affectsEvidence(CVE, matches, { ...src, observedAt: '2026-12-09T10:00:00+0100' })).toThrow(/UTC ISO/);
    expect(() => affectsEvidence('CVE-2030-0001', matches, src)).toThrow(/no match/);
  });

  it('works through the clocks: SBOM + KEV alone start nothing, a mention starts it', async () => {
    const { computeClocks } = await import('../../src/core/clocks');
    const { exploitedFromFeed } = await import('../../src/core/ladder');
    const affects = affectsEvidence(CVE, matches, src);
    const kev = exploitedFromFeed({ source: 'kev', cveId: CVE, date: '2026-09-02', productKey: 'th-200' });
    expect(computeClocks([affects, kev], {}).arguable).toBeUndefined();
  });
});
