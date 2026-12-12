import { describe, expect, it } from 'vitest';
import type { Clock } from '../../src/core/clocks';
import { deadlineBars, passedCount } from '../../src/core/deadlines';

const H = 3_600_000;
const T0 = Date.parse('2026-12-01T00:00:00.000Z');
const clock = (final14?: string): Clock => ({
  at: new Date(T0).toISOString(),
  approximate: false,
  deadlines: { ew24: new Date(T0 + 24 * H).toISOString(), notif72: new Date(T0 + 72 * H).toISOString(), ...(final14 ? { final14 } : {}) },
});

describe('deadlineBars', () => {
  it('is open early in every window', () => {
    const bars = deadlineBars(clock(), T0 + H);
    expect(bars.map((b) => b.state)).toEqual(['open', 'open', 'pending']);
    expect(bars[0]!.elapsed).toBeCloseTo(1 / 24);
  });
  it('is due soon in the last quarter of the 24 h window', () => {
    expect(deadlineBars(clock(), T0 + 19 * H)[0]!.state).toBe('due-soon');
    expect(deadlineBars(clock(), T0 + 17 * H)[0]!.state).toBe('open');
  });
  it('says passed exactly at the deadline, never overdue, with elapsed capped at 1', () => {
    const bars = deadlineBars(clock(), T0 + 24 * H);
    expect(bars[0]).toMatchObject({ state: 'passed', elapsed: 1, remainingMs: 0 });
    expect(JSON.stringify(bars)).not.toMatch(/overdue/i);
  });
  it('counts a three-day-old clock as 2 passed, final report pending without a corrective date', () => {
    const bars = deadlineBars(clock(), T0 + 80 * H);
    expect(passedCount(bars)).toBe(2);
    expect(bars[2]).toMatchObject({ state: 'pending', elapsed: 0 });
    expect(bars[2]!.dueAt).toBeUndefined();
  });
  it('shows submitted instead of passed or open once a person marked the stage', () => {
    const sub = { ew24: { at: '2026-12-01T10:00:00.000Z', by: 'acc-1' } };
    const bars = deadlineBars(clock(), T0 + 80 * H, sub);
    expect(bars.map((b) => b.state)).toEqual(['submitted', 'passed', 'pending']);
    expect(bars[0]!.submission).toEqual(sub.ew24);
    expect(passedCount(bars)).toBe(1);
    expect(deadlineBars(clock(), T0 + H, sub)[0]!.state).toBe('submitted');
  });
  it('computes the final report from the deadline it is given', () => {
    const due = new Date(T0 + 14 * 24 * H).toISOString();
    expect(deadlineBars(clock(due), T0 + 12 * 24 * H)[2]!.state).toBe('due-soon');
  });
});
