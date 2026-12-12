/** Small display helpers. Presentation only: no clock logic lives here. */

// Durations are formatted in the core, because the packet needs the same text.
import { formatDuration } from '../../../src/core/duration';
export { formatDuration };

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2 Sep 2026" from a UTC ISO string. Built by hand so every browser prints the same text. */
function day(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number) as [number, number, number];
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** "9 Dec 2026, 10:00 UTC". Always UTC so everybody reads the same time. */
export function formatUtc(iso: string): string {
  return `${day(iso)}, ${iso.slice(11, 16)} UTC`;
}

/** Date-only evidence (KEV) is shown as "on or before" its day, never as an exact time. */
export function formatEvidenceTime(iso: string, precision: 'instant' | 'day'): string {
  return precision === 'day' ? `on or before ${day(iso)}` : formatUtc(iso);
}

/** Colour and tooltip of the "KEV: …" / "OSV: …" tag. Values: "live", "snapshot <date>" or "not used". */
export function feedTag(value: string): { className: string; title: string } {
  if (value === 'live') return { className: 'badge badge-green', title: 'Fetched live during the scan.' };
  if (value.startsWith('snapshot')) return { className: 'badge badge-amber', title: 'The saved snapshot was used, not live data.' };
  return { className: 'badge badge-grey', title: 'This feed was not checked for this case.' };
}

/** "12 Dec" from a UTC ISO string: short axis labels. */
export function shortDay(iso: string): string {
  const [, m, d] = iso.slice(0, 10).split('-').map(Number) as [number, number, number, ...number[]];
  return `${d} ${MONTHS[m - 1]}`;
}

/** "in 5h 12m" / "passed 2d 3h ago": how far a deadline is from now. Display only. */
export function formatRemaining(remainingMs: number): string {
  const text = formatDuration(Math.abs(remainingMs));
  return remainingMs <= 0 ? `passed ${text} ago` : `in ${text}`;
}

/** "04:54" (UTC) from an ISO string: hour-level axis labels and same-day clock labels. */
export function shortTime(iso: string): string {
  return iso.slice(11, 16);
}
