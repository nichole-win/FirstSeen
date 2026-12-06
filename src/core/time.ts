/**
 * Strict time handling for the pure core.
 *
 * Every time the core accepts must be a UTC ISO 8601 string ending in "Z", taken from
 * a source system. Anything else is rejected with an error: we never guess, and we
 * never replace a bad value with the current time (CLAUDE.md rule 3).
 *
 * G-2.2a adds the adapters' normaliser here (Jira's `+hhmm` offsets to UTC).
 */

/** `2026-12-08T09:30:00Z` or with 1 to 9 fractional digits. Offsets like +0100 are NOT accepted. */
const UTC_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/;

/** True when `value` is a well-formed UTC ISO instant that is a real date. */
export function isUtcIso(value: string): boolean {
  if (!UTC_ISO.test(value)) return false;
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) return false;
  // `Date` quietly "fixes" impossible values: 2026-02-31 becomes March 3 and T24:00:00
  // becomes the next day. Writing the parsed time back and comparing the first 19
  // characters (down to the second) catches every such rollover.
  return new Date(ms).toISOString().slice(0, 19) === value.slice(0, 19);
}

/**
 * Milliseconds since 1970 for a UTC ISO string. Throws, naming `label`, when the
 * value is not a UTC ISO string, so callers can say which field was wrong.
 */
export function parseUtcIso(value: string, label: string): number {
  if (!isUtcIso(value)) {
    throw new Error(`${label} must be a UTC ISO string ending in Z, got "${value}"`);
  }
  return Date.parse(value);
}

/** `YYYY-MM-DDTHH:mm:ss(.fff)` then `Z`, `+hhmm` or `+hh:mm`. Jira uses `+hhmm`, Confluence `Z`. */
const WITH_OFFSET = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?)(Z|[+-]\d{2}:?\d{2})$/;

/**
 * Convert a source system's timestamp to a UTC ISO string ending in `Z` with
 * milliseconds. Strict: anything that is not a complete timestamp with a zone, or that
 * names an impossible date or offset, throws. It never falls back to the current time
 * (CLAUDE.md rule 3).
 */
export function normalizeSourceTime(value: string): string {
  const m = WITH_OFFSET.exec(value);
  if (!m) throw new Error(`source time must have a zone (Z, +hhmm or +hh:mm), got "${value}"`);
  const [, local, zone] = m as unknown as [string, string, string];
  // Check the date and clock fields on their own first: this catches Feb 31 and 24:00.
  if (!isUtcIso(`${local}Z`)) throw new Error(`source time is not a real date and time: "${value}"`);
  let offsetMinutes = 0;
  if (zone !== 'Z') {
    const digits = zone.slice(1).replace(':', '');
    const hours = Number(digits.slice(0, 2));
    const minutes = Number(digits.slice(2));
    if (hours > 23 || minutes > 59) throw new Error(`source time has an impossible offset: "${value}"`);
    offsetMinutes = (zone.startsWith('-') ? -1 : 1) * (hours * 60 + minutes);
  }
  // Local time minus its offset is UTC.
  return new Date(Date.parse(`${local}Z`) - offsetMinutes * 60_000).toISOString();
}
