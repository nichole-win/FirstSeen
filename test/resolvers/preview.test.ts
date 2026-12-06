// The preview data must be produced by the real core code and tell the demo story.
import { describe, expect, it } from 'vitest';
import { previewCase, previewCases, previewDetail } from '../../src/resolvers/preview';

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

  it('is sorted by time, is plain JSON and names the case consistently', () => {
    const times = d.evidence.map((e) => e.observedAt);
    expect([...times].sort()).toEqual(times);
    expect(JSON.parse(JSON.stringify(d))).toEqual(d);
    expect(previewCases().cases[0]).toMatchObject({ id: d.id, cveId: 'CVE-2026-48710', gapMs: 76 * HOUR });
    expect(previewCase(d.id).detail?.id).toBe(d.id);
    expect(previewCase('nope').detail).toBeNull();
  });

  it('is flagged as fixture data and carries the disclaimer', () => {
    expect(previewCases().fixture).toBe(true);
    expect(previewCases().disclaimer).toMatch(/not a legal determination/);
  });
});
