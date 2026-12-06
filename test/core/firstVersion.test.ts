// Tests for src/core/firstVersion.ts (G-1.4): which page version first contained an id.
// Patterns are the real ones measured on the spike pages: one letter per version,
// oldest first, T = the version contains the id.
import { describe, expect, it } from 'vitest';
import { findFirstVersion, type FirstVersionDeps } from '../../src/core/firstVersion';

/** Build deps from a pattern like "FFTTFFTT". Counts every real fetch in `fetched`. */
function from(pattern: string, extra: Partial<FirstVersionDeps> = {}) {
  const fetched: number[] = [];
  const versions = [...pattern].map((_, i) => ({
    number: i + 1,
    createdAt: new Date(Date.UTC(2026, 11, 1 + i, 9, 0, 0)).toISOString(),
  }));
  const deps: FirstVersionDeps = {
    versions,
    contains: async (v) => (fetched.push(v), pattern[v - 1] === 'T'),
    ...extra,
  };
  return { deps, fetched };
}
const long = `${'F'.repeat(12)}${'T'.repeat(12)}`; // 24 versions, first hit v13

describe('short pages (20 versions or fewer): linear scan, exact', () => {
  it('finds the first hit and stops there', async () => {
    const { deps, fetched } = from('FFFTTTTT');
    const r = await findFirstVersion(deps);
    expect(r).toMatchObject({ status: 'found', method: 'linear', basis: 'direct', fetches: 4 });
    expect(r.version).toEqual({ number: 4, createdAt: '2026-12-04T09:00:00.000Z' });
    expect(fetched).toEqual([1, 2, 3, 4]);
  });

  it('is exact when the id went in, out and in again (FFTTFFTT -> v3)', async () => {
    expect((await findFirstVersion(from('FFTTFFTT').deps)).version?.number).toBe(3);
  });

  it('is exact when an early mention was later removed (FTTFFFTT -> v2)', async () => {
    expect((await findFirstVersion(from('FTTFFFTT').deps)).version?.number).toBe(2);
  });

  it('reports not-found when no version has it, and handles no versions', async () => {
    expect(await findFirstVersion(from('FFFF').deps)).toMatchObject({ status: 'not-found', fetches: 4 });
    expect(await findFirstVersion({ versions: [], contains: async () => true })).toMatchObject({ status: 'not-found', fetches: 0 });
  });
});

describe('long pages (more than 20 versions): bisect', () => {
  it('finds v13 with far fewer fetches and labels it "present continuously"', async () => {
    const { deps } = from(long);
    const r = await findFirstVersion(deps);
    expect(r).toMatchObject({ status: 'found', method: 'bisect', basis: 'inferred', verified: true });
    expect(r.version?.number).toBe(13);
    expect(r.fetches).toBeLessThan(12);
    expect(r.label).toBe('present continuously since v13');
  });

  it('refuses when the newest version lacks the id, and says a full scan is needed', async () => {
    const { deps } = from(`${'F'.repeat(5)}TT${'F'.repeat(17)}`);
    const r = await findFirstVersion(deps);
    expect(r).toMatchObject({ status: 'bisect-refused', fetches: 1 });
    expect(r.version).toBeUndefined();
    expect(r.label).toMatch(/full scan/);
  });

  it('a full scan (strategy linear) is exact even on a long page', async () => {
    const r = await findFirstVersion(from('F'.repeat(3) + 'TT' + 'F'.repeat(18) + 'T').deps, { strategy: 'linear' });
    expect(r).toMatchObject({ status: 'found', method: 'linear', basis: 'direct' });
    expect(r.version?.number).toBe(4);
  });

  it('early mention removed (FTTFFFTT, small limit): bisect wrongly says v7, which is the documented limit', async () => {
    const { deps } = from('FTTFFFTT');
    const r = await findFirstVersion(deps, { strategy: 'bisect' });
    expect(r.version?.number).toBe(7);
    expect(r.label).toBe('present continuously since v7');
    expect(r.basis).toBe('inferred');
    expect(r.verified).toBe(true); // the oldest version lacks it, so the probe cannot see this case
  });

  it('the oldest-version probe catches a broken assumption and falls back to a linear scan', async () => {
    const { deps } = from('TFFFTTTT');
    const r = await findFirstVersion(deps, { strategy: 'bisect' });
    expect(r).toMatchObject({ status: 'found', method: 'linear', basis: 'direct' });
    expect(r.version?.number).toBe(1);
  });

  it('the linear limit can be changed', async () => {
    expect((await findFirstVersion(from('FFFFFTTT').deps, { linearLimit: 4 })).method).toBe('bisect');
    expect((await findFirstVersion(from('FFFFFTTT').deps, { linearLimit: 8 })).method).toBe('linear');
  });
});

describe('cache: versions never change, so answers are kept', () => {
  function memoryCache() {
    const store = new Map<number, boolean>();
    return { store, cache: { get: async (v: number) => store.get(v), set: async (v: number, hit: boolean) => void store.set(v, hit) } };
  }

  it('stores what it fetched and does not fetch it again', async () => {
    const { store, cache } = memoryCache();
    const first = from(long, { cache });
    const r1 = await findFirstVersion(first.deps);
    expect(r1.cacheHits).toBe(0);
    expect(store.size).toBe(r1.fetches);

    const second = from(long, { cache });
    const r2 = await findFirstVersion(second.deps);
    expect(second.fetched).toEqual([]); // nothing fetched
    expect(r2).toMatchObject({ fetches: 0, version: r1.version });
    expect(r2.cacheHits).toBe(r1.fetches);
  });

  it('a cached "false" is used too, and a version is never fetched twice in one run', async () => {
    const { deps, fetched } = from(long);
    await findFirstVersion(deps);
    expect(new Set(fetched).size).toBe(fetched.length);
    const { cache } = memoryCache();
    await cache.set(1, false);
    const again = from('FT', { cache });
    await findFirstVersion(again.deps);
    expect(again.fetched).toEqual([2]);
  });
});

describe('input handling', () => {
  it('sorts versions given in any order and ignores duplicates', async () => {
    const { deps } = from('FFTT');
    const shuffled = { ...deps, versions: [deps.versions[3]!, deps.versions[0]!, deps.versions[2]!, deps.versions[1]!, deps.versions[1]!] };
    expect((await findFirstVersion(shuffled)).version?.number).toBe(3);
  });

  it('rejects a version time that is not a UTC ISO string, naming the version', async () => {
    const { deps } = from('FT');
    const bad = { ...deps, versions: [{ number: 1, createdAt: '2026-12-01T09:00:00+0100' }, deps.versions[1]!] };
    await expect(findFirstVersion(bad)).rejects.toThrow(/version 1/);
  });

  it('passes fetch errors up instead of guessing', async () => {
    const { deps } = from('FFT');
    await expect(findFirstVersion({ ...deps, contains: async () => { throw new Error('429 rate limited'); } })).rejects.toThrow(/429/);
  });
});
