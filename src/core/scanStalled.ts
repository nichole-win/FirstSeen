/**
 * Is a "running" scan really still running? (goal G-13.3). A queued step can be lost, and the
 * setup screen must never stay locked because of it. Pure code: `now` is passed in.
 */

/** One step may run for up to 15 minutes (timeoutSeconds in manifest.yml), so wait longer. */
export const STALLED_AFTER_MS = 20 * 60 * 1000;

export function isStalled(progress: { status: string; updatedAt?: string }, now: number): boolean {
  if (progress.status !== 'running') return false;
  // Records written before this goal have no time: they are old, so they count as stalled.
  return !progress.updatedAt || now - Date.parse(progress.updatedAt) > STALLED_AFTER_MS;
}
