import { describe, expect, it } from 'vitest';
import { pickCase } from '../../src/core/pickCase';

const NOW = Date.parse('2026-12-19T00:00:00.000Z');
const clock = (at: string) => ({ at });

describe('pickCase: which case to open first', () => {
  it('returns nothing for an empty list', () => {
    expect(pickCase([], NOW)).toBeUndefined();
  });

  it('prefers the longest story: a long wait beats a short recorded gap', () => {
    const cases = [
      { id: 'short-gap', gapMs: 3 * 3_600_000, arguable: clock('2026-12-06T19:00:00.000Z'), archived: false },
      { id: 'long-wait', arguable: clock('2026-12-11T05:00:00.000Z'), archived: false },
    ];
    expect(pickCase(cases, NOW)).toBe('long-wait');
  });

  it('skips archived cases', () => {
    const cases = [
      { id: 'old', gapMs: 999_999_999, archived: true },
      { id: 'live', gapMs: 1, archived: false },
    ];
    expect(pickCase(cases, NOW)).toBe('live');
  });

  it('keeps list order when nothing has a clock, and falls back to an archived case', () => {
    expect(pickCase([{ id: 'a', archived: false }, { id: 'b', archived: false }], NOW)).toBe('a');
    expect(pickCase([{ id: 'z', archived: true }], NOW)).toBe('z');
  });
});
