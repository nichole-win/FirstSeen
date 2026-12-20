import { describe, expect, it } from 'vitest';
import { dialWords, LAP_MS, listElapsed, pitchFor, spiralPath, windings } from '../../src/core/windings';

const H = 3_600_000;

describe('windings: one lap is the 24 hours', () => {
  it('counts laps', () => {
    expect(windings(12 * H)).toEqual({ laps: 0.5, capped: false });
    expect(windings(76 * H).laps).toBeCloseTo(3.1667, 3);
  });
  it('never winds backwards', () => expect(windings(-5 * H).laps).toBe(0));
  it('stops at the cap and says so', () => {
    expect(windings(400 * LAP_MS)).toEqual({ laps: 10, capped: true });
    expect(windings(10 * LAP_MS).capped).toBe(false);
  });
});

describe('spiralPath', () => {
  const shape = { c: 100, r0: 50, pitch: 10 };
  const ends = (d: string) => { const p = d.slice(2).split(' L ').map((s) => s.split(' ').map(Number)); return [p[0], p[p.length - 1]]; };
  it('starts at 12 o’clock and ends one pitch further out after a lap', () => {
    expect(ends(spiralPath(0, 1, shape))).toEqual([[100, 50], [100, 40]]);
  });
  it('runs clockwise: a quarter lap is at 3 o’clock', () => {
    expect(ends(spiralPath(0, 0.25, shape))[1]).toEqual([152.5, 100]);
  });
  it('joins the next stretch without a gap', () => {
    expect(ends(spiralPath(0, 1, shape))[1]).toEqual(ends(spiralPath(1, 2, shape))[0]);
  });
  it('is empty when there is nothing to draw', () => expect(spiralPath(1, 1, shape)).toBe(''));
  it('always fits the room it was given', () => {
    for (const laps of [0, 0.4, 3.2, 10]) expect(pitchFor(laps, 90, 24) * laps).toBeLessThanOrEqual(90.0001);
  });
});

describe('dialWords', () => {
  it.each([[0, '24h', 'left'], [6 * H, '18h', 'left'], [23.5 * H, '30m', 'left'], [24 * H, '0m', 'late'], [30 * H, '6h', 'late'], [76 * H, '2d 4h', 'late']])('%d ms', (ms, value, label) => {
    expect(dialWords(ms)).toEqual({ value, label });
  });
  it('says "then" once a person has spoken up', () => {
    expect(dialWords(4 * H, true)).toEqual({ value: '20h', label: 'left then' });
    expect(dialWords(30 * H, true).label).toBe('late');
  });
});

describe('listElapsed: the small clock agrees with the task beside it', () => {
  const arguable = { at: '2026-12-08T10:00:00.000Z' } as never;
  const now = Date.parse('2026-12-10T10:00:00.000Z');
  it('runs until now while the early warning is unsent', () => expect(listElapsed({ arguable }, now)).toBe(48 * H));
  it('stops when the early warning was sent', () => expect(listElapsed({ arguable, submissions: { ew24: { at: '2026-12-08T16:00:00.000Z' } } as never }, now)).toBe(6 * H));
  it('has nothing to show without a clock', () => expect(listElapsed({}, now)).toBeUndefined());
});
