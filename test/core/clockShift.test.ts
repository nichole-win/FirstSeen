import { describe, expect, it } from 'vitest';
import { describeClockShift } from '../../src/core/clockShift';

const at = (iso: string) => ({ at: iso });
describe('describeClockShift', () => {
  it('says unchanged when the time is the same', () => {
    expect(describeClockShift(at('2026-12-06T19:04:00.000Z'), at('2026-12-06T19:04:00.000Z'))).toMatchObject({ kind: 'same', text: 'Decision saved. The arguable clock is unchanged.' });
  });
  it('shows a later move with a plus sign and the duration', () => {
    const r = describeClockShift(at('2026-12-06T19:04:00.000Z'), at('2026-12-06T22:39:00.000Z'));
    expect(r).toMatchObject({ kind: 'shifted', deltaMs: 3 * 3600_000 + 35 * 60_000 });
    expect(r.text).toContain('+3h 35m');
    expect(r.text).toContain('Deadlines recalculated');
  });
  it('shows an earlier move with a minus sign', () => {
    expect(describeClockShift(at('2026-12-08T10:00:00.000Z'), at('2026-12-05T06:00:00.000Z')).text).toContain('−3d 4h');
  });
  it('handles a clock that appears or disappears, and none at all', () => {
    expect(describeClockShift(undefined, at('2026-12-08T10:00:00.000Z')).kind).toBe('set');
    expect(describeClockShift(at('2026-12-08T10:00:00.000Z'), undefined).kind).toBe('lost');
    expect(describeClockShift(undefined, undefined).kind).toBe('same');
  });
});
