import { describe, expect, it } from 'vitest';
import { layoutTimeline, LANES } from '../../src/core/timeline';

const ev = (id: string, kind: (typeof LANES)[number], observedAt: string, precision: 'instant' | 'day' = 'instant', rejected = false) => ({
  id, kind, observedAt, precision,
  ...(rejected ? { assessment: { decision: 'rejected' as const, by: 'x', at: observedAt, reason: '' } } : {}),
});

describe('layoutTimeline', () => {
  const evidence = [
    ev('a', 'MENTIONED', '2026-12-01T00:00:00.000Z'),
    ev('b', 'EXPLOITED', '2026-12-05T00:00:00.000Z'),
    ev('c', 'EXPLOITED', '2026-12-05T00:00:00.000Z'),
  ];
  it('keeps every position inside 0..1, in time order', () => {
    const l = layoutTimeline({ evidence });
    for (const i of l.items) expect(i.x).toBeGreaterThan(0), expect(i.x).toBeLessThan(1);
    expect(l.items[0]!.x).toBeLessThan(l.items[1]!.x);
    expect(l.items[0]!.lane).toBe(0);
  });
  it('stacks items with an identical time in the same lane', () => {
    const l = layoutTimeline({ evidence });
    expect(l.items.filter((i) => i.kind === 'EXPLOITED').map((i) => i.stack)).toEqual([0, 1]);
  });
  it('does not stack the same time in different lanes', () => {
    const l = layoutTimeline({ evidence: [ev('a', 'MENTIONED', '2026-12-01T00:00:00.000Z'), ev('b', 'AFFECTS_PRODUCT', '2026-12-01T00:00:00.000Z')] });
    expect(l.items.map((i) => i.stack)).toEqual([0, 0]);
  });
  it('gives day-precision items a span to the end of their day', () => {
    const l = layoutTimeline({ evidence: [ev('k', 'EXPLOITED', '2026-12-03T00:00:00.000Z', 'day'), ev('m', 'MENTIONED', '2026-12-05T00:00:00.000Z')] });
    const k = l.items.find((i) => i.id === 'k')!;
    expect(k.spanTo).toBeGreaterThan(k.x);
    expect(l.items.find((i) => i.id === 'm')!.spanTo).toBeUndefined();
  });
  it('shades the gap between the two clocks, either order', () => {
    const l = layoutTimeline({ evidence, arguable: { at: '2026-12-05T00:00:00.000Z' }, started: { at: '2026-12-08T00:00:00.000Z' } });
    expect(l.gap!.from).toBeCloseTo(l.arguableX!);
    expect(l.gap!.to).toBeCloseTo(l.startedX!);
    expect(layoutTimeline({ evidence, arguable: { at: '2026-12-08T00:00:00.000Z' }, started: { at: '2026-12-05T00:00:00.000Z' } }).gap!.from).toBeCloseTo(l.arguableX!);
  });
  it('has no gap with one clock, and extends the axis to a started clock beyond the evidence', () => {
    const l = layoutTimeline({ evidence, started: { at: '2026-12-20T00:00:00.000Z' } });
    expect(l.gap).toBeUndefined();
    expect(l.startedX).toBeLessThan(1);
    expect(l.items.every((i) => i.x < l.startedX!)).toBe(true);
  });
  it('flags rejected items and survives empty input', () => {
    expect(layoutTimeline({ evidence: [ev('r', 'MENTIONED', '2026-12-01T00:00:00.000Z', 'instant', true)] }).items[0]!.rejected).toBe(true);
    const empty = layoutTimeline({ evidence: [] });
    expect(empty.items).toEqual([]);
    expect(empty.endMs).toBeGreaterThan(empty.startMs);
  });
  it('puts day ticks at UTC midnight', () => {
    const l = layoutTimeline({ evidence });
    expect(l.ticks.length).toBeGreaterThan(1);
    for (const t of l.ticks) expect(t.at.slice(11)).toBe('00:00:00.000Z');
  });
  it('uses whole-hour ticks when the axis spans under 48 hours', () => {
    const l = layoutTimeline({
      evidence: [{ id: 'a', kind: 'MENTIONED', observedAt: '2026-12-11T04:54:00.000Z', precision: 'instant' }],
      arguable: { at: '2026-12-11T04:54:00.000Z' },
      started: { at: '2026-12-11T15:30:00.000Z' },
    });
    expect(l.tickUnit).toBe('hour');
    expect(l.ticks.length).toBeGreaterThan(2);
    for (const t of l.ticks) expect(t.at.slice(14)).toBe('00:00.000Z');
    expect(l.endMs - l.startMs).toBeLessThan(24 * 3_600_000);
  });
  it('pins a date-only item months away to the edge so the gap stays readable', () => {
    const l = layoutTimeline({
      evidence: [ev('kev', 'EXPLOITED', '2026-08-30T00:00:00.000Z', 'day'), ev('m', 'MENTIONED', '2026-12-06T10:00:00.000Z'), ev('x', 'EXPLOITED', '2026-12-06T19:04:00.000Z')],
      arguable: { at: '2026-12-06T19:04:00.000Z' },
      started: { at: '2026-12-06T22:40:00.000Z' },
    });
    const kev = l.items.find((i) => i.id === 'kev')!;
    expect(kev.clamped).toBe('before');
    expect(kev.spanTo).toBeUndefined();
    expect(l.gap!.to - l.gap!.from).toBeGreaterThan(0.1);
  });
  it('does not pin an item that is near the story', () => {
    const l = layoutTimeline({ evidence: [ev('k', 'EXPLOITED', '2026-12-03T00:00:00.000Z', 'day'), ev('m', 'MENTIONED', '2026-12-05T00:00:00.000Z')] });
    expect(l.items.every((i) => i.clamped === undefined)).toBe(true);
  });
  it('shows a listing a week away at its real place while there is no clock, but pins a very old one', () => {
    const at = (kev: string) => layoutTimeline({ evidence: [ev('a', 'AFFECTS_PRODUCT', '2026-12-08T10:00:00.000Z'), ev('k', 'EXPLOITED', kev, 'day')] });
    expect(at('2026-12-16T00:00:00.000Z').items.find((i) => i.id === 'k')!.clamped).toBeUndefined();
    expect(at('2026-12-16T00:00:00.000Z').tickUnit).toBe('day');
    expect(at('2025-12-05T00:00:00.000Z').items.find((i) => i.id === 'k')!.clamped).toBe('before');
  });
});
