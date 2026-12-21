/**
 * How a length of time is written. Shared by the UI and the packet, so the case
 * header and the text a person copies into a report can never disagree.
 */
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** `76 h` -> "3d 4h", `3 h 35 min` -> "3h 35m". Negative values keep their sign. */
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

/** The same length in full words, for a headline: `76 h` -> "3 days 4 hours". Never negative. */
export function formatDurationLong(ms: number): string {
  const abs = Math.abs(ms);
  const days = Math.floor(abs / DAY);
  const hours = Math.floor((abs % DAY) / HOUR);
  const minutes = Math.floor((abs % HOUR) / 60_000);
  const part = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
  const parts = days > 0 ? [part(days, 'day'), hours > 0 && part(hours, 'hour')] : [hours > 0 && part(hours, 'hour'), (minutes > 0 || hours === 0) && `${minutes} min`];
  return parts.filter(Boolean).join(' ');
}
