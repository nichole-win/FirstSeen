/**
 * SPIKE ONLY (G-0.5a, S2b): throwaway versions of the "first page version that
 * contains an id" search from SPEC 2.5. The tested, permanent version is G-1.4
 * in src/core/firstVersion.ts; this one exists to try both strategies on real pages.
 *
 * Both functions take the version numbers (oldest first) and an injected
 * `contains(version)` check, so they can be tested without Forge.
 */

export interface FirstVersionResult {
  /** The version number found, or null if the id is not in the newest version. */
  first: number | null;
  /** How many `contains` calls (page fetches) it took. */
  checks: number;
  /** What the result means. */
  note: string;
}

/** Wraps `contains` so each version is only ever fetched once, and counts the fetches. */
function memoise(contains: (version: number) => Promise<boolean>) {
  const seen = new Map<number, boolean>();
  return {
    check: async (version: number) => {
      if (!seen.has(version)) seen.set(version, await contains(version));
      return seen.get(version) as boolean;
    },
    count: () => seen.size,
  };
}

/** Exact: look at every version from the oldest until the id appears. */
export async function linearFirst(
  versions: number[],
  contains: (version: number) => Promise<boolean>,
): Promise<FirstVersionResult> {
  const m = memoise(contains);
  for (const v of versions) {
    if (await m.check(v)) return { first: v, checks: m.count(), note: 'first version containing the id (exact)' };
  }
  return { first: null, checks: m.count(), note: 'never found' };
}

/**
 * Fast: assumes that once the id is added it stays. Binary search for the oldest
 * version of the continuous run that ends at the newest version. If the id was
 * added, removed and added again, this reports the START OF THE LATEST RUN, which
 * can be later than the true first mention.
 */
export async function bisectFirst(
  versions: number[],
  contains: (version: number) => Promise<boolean>,
): Promise<FirstVersionResult> {
  const m = memoise(contains);
  const newest = versions[versions.length - 1];
  if (newest === undefined || !(await m.check(newest))) {
    return { first: null, checks: m.count(), note: 'not in the newest version: bisect cannot work, use a full scan' };
  }
  let low = 0; // lowest index that might still be the answer
  let high = versions.length - 1; // index known to contain the id
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (await m.check(versions[mid] as number)) high = mid;
    else low = mid + 1;
  }
  return {
    first: versions[low] as number,
    checks: m.count(),
    note: `present continuously since v${versions[low]} (an earlier, removed mention would be missed)`,
  };
}
