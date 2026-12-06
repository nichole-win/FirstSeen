/** Small display helpers. Presentation only: no clock logic lives here. */

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** `76 h` -> "3d 4h". Negative values keep their sign ("-0d 10h" is shown as "-10h"). */
export function formatDuration(ms: number): string {
  const sign = ms < 0 ? '-' : '';
  const abs = Math.abs(ms);
  const days = Math.floor(abs / DAY);
  const hours = Math.floor((abs % DAY) / HOUR);
  const minutes = Math.floor((abs % HOUR) / 60_000);
  if (days > 0) return `${sign}${days}d ${hours}h`;
  if (hours > 0) return `${sign}${hours}h ${minutes}m`;
  return `${sign}${minutes}m`;
}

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
