import { describe, expect, it } from 'vitest';
import { layoutTimeline } from '../src/core/timeline';

const evidence = [{ id: 'a', kind: 'MENTIONED' as const, observedAt: '2026-12-11T04:54:00.000Z', precision: 'instant' as const }];
const arguable = { at: '2026-12-11T04:54:00.000Z' };
const now = Date.parse('2026-12-19T00:00:00.000Z');

describe('timeline while no awareness clock is started', () => {
  it('runs the axis to now and shades the wait', () => {
    const l = layoutTimeline({ evidence, arguable, now });
    expect(l.endMs).toBeGreaterThan(now);
    expect(l.waiting?.from).toBeCloseTo(l.arguableX!);
    expect(l.waiting?.to).toBeCloseTo(l.nowX!);
    expect(l.nowX!).toBeGreaterThan(0.9);
    expect(l.tickUnit).toBe('day');
  });
  it('has no wait once a clock is started, or without now or an arguable clock', () => {
    for (const input of [{ evidence, arguable, started: { at: '2026-12-12T00:00:00.000Z' }, now }, { evidence, arguable }, { evidence, now }]) {
      const l = layoutTimeline(input);
      expect(l.waiting).toBeUndefined();
      expect(l.nowX).toBeUndefined();
    }
  });
});
