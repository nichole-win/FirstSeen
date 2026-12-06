// The preview data must be produced by the real core code and tell the demo story.
import { describe, expect, it } from 'vitest';
import { previewDetail } from '../../src/resolvers/preview';

const HOUR = 3_600_000;

describe('preview fixture', () => {
  const d = previewDetail();

  it('shows the 3 day 4 hour gap from the real clocks', () => {
    expect(d.clocks.arguable?.at).toBe('2026-12-09T10:00:00.000Z');
    expect(d.clocks.decidedBy).toBe('affects');
    expect(d.gapMs).toBe(76 * HOUR);
  });

  it('climbs the ladder to EXPLOITED, not yet ASSESSED, with a day-precision KEV entry', () => {
    expect(d.ladder).toEqual({ rung: 'EXPLOITED', reached: ['MENTIONED', 'AFFECTS_PRODUCT', 'EXPLOITED'], assessed: false });
    expect(d.evidence.find((e) => e.source === 'kev')?.precision).toBe('day');
  });

  it('is sorted by time and is plain JSON', () => {
    const times = d.evidence.map((e) => e.observedAt);
    expect([...times].sort()).toEqual(times);
    expect(JSON.parse(JSON.stringify(d))).toEqual(d);
  });
});
