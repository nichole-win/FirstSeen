/**
 * Which version of a Confluence page first contained an id (SPEC 2.5, goal G-1.4).
 *
 * The evidence time of a Confluence mention is the `createdAt` of the FIRST page
 * version that contains the id. Pure code: the caller injects the version list and a
 * `contains(version)` check (which fetches the old body), so this file never touches
 * Forge or the network and can be tested with plain patterns.
 *
 * Two strategies:
 *  - linear: look from the oldest version and stop at the first hit. Exact.
 *  - bisect: binary search, assuming that once added the id stays. It needs the NEWEST
 *    version to contain the id, and it misses an early mention that was later removed
 *    (measured on a real page: true v2, reported v7). So its answer is labelled
 *    "present continuously since vN" and has basis `inferred`.
 * `auto` uses linear up to 20 versions and bisect above that.
 */
import { parseUtcIso } from './time';

export interface VersionInfo {
  number: number;
  /** UTC ISO time the version was saved, from Confluence. */
  createdAt: string;
}

/** Optional store for answers. A version never changes, so a stored answer is permanent. */
export interface VersionCache {
  get(version: number): Promise<boolean | undefined>;
  set(version: number, contains: boolean): Promise<void>;
}

export interface FirstVersionDeps {
  /** Every version of the page, in any order. */
  versions: VersionInfo[];
  /** Does this version's body contain the id? Fetches the body; may throw. */
  contains(version: number): Promise<boolean>;
  cache?: VersionCache;
}

export interface FirstVersionOptions {
  strategy?: 'auto' | 'linear' | 'bisect';
  /** Pages with at most this many versions are scanned linearly in `auto` mode. Default 20. */
  linearLimit?: number;
}

export interface FirstVersionResult {
  /** found; not-found (no version has it); bisect-refused (newest lacks it, run a full scan). */
  status: 'found' | 'not-found' | 'bisect-refused';
  version?: VersionInfo;
  method: 'linear' | 'bisect';
  /** `direct` when exact (linear), `inferred` when it rests on the "stays once added" assumption. */
  basis: 'direct' | 'inferred';
  /** For the UI: what the result means. */
  label: string;
  /** Bisect only: the cheap check of the oldest version did not contradict the assumption. */
  verified?: boolean;
  /** Bodies actually fetched. */
  fetches: number;
  /** Answers served from the cache. */
  cacheHits: number;
}

/** Wrap `contains` so each version is answered once per run, from the cache if possible. */
function lookup(deps: FirstVersionDeps) {
  const answers = new Map<number, boolean>();
  const stats = { fetches: 0, cacheHits: 0 };
  const check = async (version: number): Promise<boolean> => {
    const known = answers.get(version);
    if (known !== undefined) return known;
    const cached = await deps.cache?.get(version);
    let answer: boolean;
    if (cached !== undefined) {
      stats.cacheHits += 1;
      answer = cached;
    } else {
      answer = await deps.contains(version);
      stats.fetches += 1;
      await deps.cache?.set(version, answer);
    }
    answers.set(version, answer);
    return answer;
  };
  return { check, stats };
}

export async function findFirstVersion(
  deps: FirstVersionDeps,
  options: FirstVersionOptions = {},
): Promise<FirstVersionResult> {
  // Sort oldest first, drop duplicates, and refuse bad times before fetching anything.
  const byNumber = new Map<number, VersionInfo>();
  for (const v of deps.versions) {
    parseUtcIso(v.createdAt, `createdAt of version ${v.number}`);
    byNumber.set(v.number, v);
  }
  const versions = [...byNumber.values()].sort((a, b) => a.number - b.number);

  const strategy = options.strategy ?? 'auto';
  const useLinear = strategy === 'linear' || (strategy === 'auto' && versions.length <= (options.linearLimit ?? 20));
  const { check, stats } = lookup(deps);

  const linear = async (): Promise<FirstVersionResult> => {
    for (const version of versions) {
      if (await check(version.number)) {
        return { status: 'found', version, method: 'linear', basis: 'direct', label: `first appears in v${version.number}`, ...stats };
      }
    }
    return { status: 'not-found', method: 'linear', basis: 'direct', label: 'not found in any version', ...stats };
  };
  if (useLinear || versions.length === 0) return linear();

  // Bisect. The newest version must contain the id, or the assumption has no anchor.
  const newest = versions[versions.length - 1] as VersionInfo;
  if (!(await check(newest.number))) {
    return {
      status: 'bisect-refused',
      method: 'bisect',
      basis: 'inferred',
      label: 'not in the newest version, so a quick search cannot work: run a full scan',
      ...stats,
    };
  }
  let low = 0; // lowest index that could still be the answer
  let high = versions.length - 1; // an index known to contain the id
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (await check((versions[mid] as VersionInfo).number)) high = mid;
    else low = mid + 1;
  }
  // Verify with one cheap probe: if the OLDEST version has the id but the search said
  // later, the "stays once added" assumption is false here, so scan every version.
  const oldest = versions[0] as VersionInfo;
  if (low > 0 && (await check(oldest.number))) return linear();

  const version = versions[low] as VersionInfo;
  return {
    status: 'found',
    version,
    method: 'bisect',
    basis: 'inferred',
    label: `present continuously since v${version.number}`,
    verified: true,
    ...stats,
  };
}
