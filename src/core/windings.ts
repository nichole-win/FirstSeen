/**
 * The clock that overflows (goal G-19.1). One lap is the 24 hours the law gives. Time after that
 * keeps winding outwards, so a person can SEE how late a case is before reading a number.
 *
 * Pure geometry: no React, no `Date.now()`.
 */
import type { Clock } from './clocks';
import { formatDuration } from './duration';
import type { Submissions } from './deadlines';

export const LAP_MS = 24 * 3_600_000;
/** More laps than this would be hairlines, so the drawing stops here and the caption says so. */
export const MAX_LAPS = 10;

export interface Windings {
  /** Laps to draw, after the cap. 1 is the whole 24 hours. */
  laps: number;
  /** Some laps are not drawn. */
  capped: boolean;
}

export function windings(elapsedMs: number, max = MAX_LAPS): Windings {
  const laps = Math.max(0, elapsedMs) / LAP_MS;
  return { laps: Math.min(laps, max), capped: laps > max };
}

/** Distance between laps: wide for a few laps, tighter for many, so the last one always fits. */
export function pitchFor(laps: number, room: number, widest: number): number {
  return Math.min(widest, room / Math.max(laps, 1));
}

/**
 * SVG path of a spiral around (c, c), clockwise from 12 o'clock. `from` and `to` are in laps;
 * each lap moves outwards by `pitch`. An empty stretch gives an empty path.
 */
export function spiralPath(from: number, to: number, shape: { c: number; r0: number; pitch: number }): string {
  if (!(to > from)) return '';
  const steps = Math.max(1, Math.ceil((to - from) * 72)); // one point every 5 degrees or less
  const points: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const lap = from + ((to - from) * i) / steps;
    const angle = lap * 2 * Math.PI;
    const r = shape.r0 + shape.pitch * lap;
    points.push(`${(shape.c + r * Math.sin(angle)).toFixed(2)} ${(shape.c - r * Math.cos(angle)).toFixed(2)}`);
  }
  return `M ${points.join(' L ')}`;
}

/**
 * The words in the middle of the clock: what is left of the 24 hours, or how late it is.
 * `stopped`: a person said "we know", so this is what was left THEN, not now.
 */
export function dialWords(elapsedMs: number, stopped = false): { value: string; label: string } {
  const left = LAP_MS - Math.max(0, elapsedMs);
  // Whole hours while there are any: the headline beside it carries the minutes.
  const short = (ms: number) => (ms >= 3_600_000 && ms < LAP_MS ? `${Math.floor(ms / 3_600_000)}h` : ms === LAP_MS ? '24h' : formatDuration(ms));
  return left > 0 ? { value: short(left), label: stopped ? 'left then' : 'left' } : { value: short(-left), label: 'late' };
}

/**
 * Time on the small clock in the case list. It sits beside the next task ("overdue", "2h left"),
 * so it counts the same thing: from the evidence until the early warning was sent, or until now.
 */
export function listElapsed(c: { arguable?: Clock; submissions?: Submissions }, now: number): number | undefined {
  if (!c.arguable) return undefined;
  const sent = c.submissions?.ew24?.at;
  return Math.max(0, (sent ? Date.parse(sent) : now) - Date.parse(c.arguable.at));
}
