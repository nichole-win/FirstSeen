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

/** "9 Dec 2026, 10:00 UTC". Always UTC so everybody reads the same time. */
export function formatUtc(iso: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
  return `${date}, ${time} UTC`;
}

/** Date-only evidence (KEV) is shown as "on or before" its day, never as an exact time. */
export function formatEvidenceTime(iso: string, precision: 'instant' | 'day'): string {
  if (precision === 'day') {
    const day = new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    return `on or before ${day}`;
  }
  return formatUtc(iso);
}
