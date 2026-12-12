/**
 * What a review decision did to the arguable clock (goal G-8.3), as one plain sentence for the
 * banner shown right after Accept, Reject or Undo. Display only: it compares two clock results
 * that were both computed from stored evidence, and never uses "now".
 *
 * Direction: "+" means the arguable clock moved LATER (its deadlines move later too), "−" means
 * earlier. Rejecting the evidence that set the clock usually moves it later; accepting evidence
 * that was rejected, or undoing a rejection, can move it earlier.
 */
import type { Clock } from './clocks';
import { formatDuration } from './duration';

export interface ClockShift {
  /** `shifted`: the time moved. `same`: nothing changed. `set` / `lost`: it appeared or disappeared. */
  kind: 'shifted' | 'same' | 'set' | 'lost';
  /** Signed milliseconds for `shifted`. */
  deltaMs?: number;
  /** The sentence to show. */
  text: string;
}

const utc = (iso: string) => `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;

export function describeClockShift(before: Pick<Clock, 'at'> | undefined, after: Pick<Clock, 'at'> | undefined): ClockShift {
  if (!before && !after) return { kind: 'same', text: 'Decision saved. The arguable clock is not available yet, so nothing moved.' };
  if (!before && after) return { kind: 'set', text: `Decision saved. The arguable clock now starts ${utc(after.at)}; deadlines were calculated.` };
  if (before && !after) return { kind: 'lost', text: 'Decision saved. The arguable clock is no longer available (a required kind of evidence is now excluded); its deadlines were removed.' };
  const delta = Date.parse(after!.at) - Date.parse(before!.at);
  if (delta === 0) return { kind: 'same', text: 'Decision saved. The arguable clock is unchanged.' };
  const sign = delta > 0 ? '+' : '−';
  return { kind: 'shifted', deltaMs: delta, text: `Arguable clock shifted ${sign}${formatDuration(Math.abs(delta))} (now ${utc(after!.at)}). Deadlines recalculated.` };
}
