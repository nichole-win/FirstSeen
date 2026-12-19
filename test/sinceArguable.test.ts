import { describe, expect, it } from 'vitest';
import { msSince } from '../src/core/deadlines';

describe('msSince (how long a clock has been waiting; display only)', () => {
  const at = '2026-12-11T04:54:00.000Z';
  it('counts from the clock time to the injected now', () => {
    expect(msSince(at, Date.parse('2026-12-19T00:54:00.000Z'))).toBe((7 * 24 + 20) * 3_600_000);
  });
  it('is undefined for a time in the future or an unreadable one', () => {
    expect(msSince(at, Date.parse('2026-12-10T00:00:00.000Z'))).toBeUndefined();
    expect(msSince('not a date', Date.parse(at))).toBeUndefined();
  });
});
