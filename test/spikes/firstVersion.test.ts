// Unit tests for the throwaway first-version strategies (G-0.5a). The patterns
// match the real pages the spike runs on, so the live results can be compared.
import { describe, expect, it } from 'vitest';
import { bisectFirst, linearFirst } from '../../src/spikes/firstVersion';

/** Build `contains` from a string like "FFTTFFTT" (one letter per version, oldest first). */
const pattern = (p: string) => ({
  versions: [...p].map((_, i) => i + 1),
  contains: async (v: number) => p[v - 1] === 'T',
});

describe('first-version strategies', () => {
  it('continuous: both find v4, bisect with fewer fetches on long pages', async () => {
    const { versions, contains } = pattern('FFFTTTTT');
    expect((await linearFirst(versions, contains)).first).toBe(4);
    expect((await bisectFirst(versions, contains)).first).toBe(4);
    const long = pattern(`${'F'.repeat(12)}${'T'.repeat(12)}`);
    const linear = await linearFirst(long.versions, long.contains);
    const bisect = await bisectFirst(long.versions, long.contains);
    expect([linear.first, bisect.first]).toEqual([13, 13]);
    expect(bisect.checks).toBeLessThan(linear.checks);
  });

  it('flapping (in, out, in): linear is exact', async () => {
    const { versions, contains } = pattern('FFTTFFTT');
    expect((await linearFirst(versions, contains)).first).toBe(3);
  });

  it('early mention that was removed: bisect reports the latest run, linear the true first', async () => {
    const { versions, contains } = pattern('FTTFFFTT');
    expect((await linearFirst(versions, contains)).first).toBe(2);
    const bisect = await bisectFirst(versions, contains);
    expect(bisect.first).toBe(7);
    expect(bisect.note).toContain('present continuously since v7');
  });

  it('refuses to bisect when the newest version lacks the id', async () => {
    const { versions, contains } = pattern('FTTFF');
    expect((await bisectFirst(versions, contains)).first).toBeNull();
    expect((await linearFirst(versions, contains)).first).toBe(2);
  });

  it('handles an empty version list and never fetches a version twice', async () => {
    expect((await linearFirst([], async () => true)).first).toBeNull();
    expect((await bisectFirst([], async () => true)).first).toBeNull();
    const calls: number[] = [];
    await bisectFirst([1, 2, 3, 4], async (v) => (calls.push(v), v >= 2));
    expect(new Set(calls).size).toBe(calls.length);
  });
});
