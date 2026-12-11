/** Small display helpers. Presentation only: no clock logic lives here. */

// Durations are formatted in the core, because the packet needs the same text.
export { formatDuration } from '../../../src/core/duration';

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
