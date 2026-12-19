/**
 * Deadline status for the three CRA Art. 14 stages (goal G-7.4a).
 *
 * DISPLAY ONLY. `now` is injected by the caller (the browser's clock) and is never used to
 * date evidence. "Passed" means the deadline time is behind us. "Submitted" means a person
 * marked that stage as submitted (goal G-7.11); FirstSeen cannot verify it and sends nothing.
 * The word stays "Passed", never "Overdue": that would be a legal judgement.
 *
 * Pure function: no Forge, no network, no `Date.now()`.
 */
import type { Clock } from './clocks';
import type { Case } from './types';
import { parseUtcIso } from './time';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

export type DeadlineStage = 'ew24' | 'notif72' | 'final14';
/** `pending`: the deadline cannot be computed yet (no corrective measure date for the final report). */
/** `submitted`: a person recorded that this report went out. */
export type DeadlineState = 'passed' | 'due-soon' | 'open' | 'pending' | 'submitted';

export type Submissions = NonNullable<Case['submissions']>;

export interface DeadlineBar {
  stage: DeadlineStage;
  label: string;
  /** UTC ISO time the deadline falls due; absent while `pending`. */
  dueAt?: string;
  state: DeadlineState;
  /** How much of the window has gone by, 0 to 1 (1 once passed). 0 while pending. */
  elapsed: number;
  /** Milliseconds until the deadline (negative once passed). Absent while pending. */
  remainingMs?: number;
  /** Who marked it submitted and when, when `state` is `submitted`. */
  submission?: { at: string; by: string };
}

/** Per stage: label, how long the window is, and how close to the end counts as "due soon". */
const STAGES: { stage: DeadlineStage; label: string; windowMs: number; soonMs: number }[] = [
  { stage: 'ew24', label: '24 h early warning', windowMs: 24 * HOUR_MS, soonMs: 6 * HOUR_MS },
  { stage: 'notif72', label: '72 h notification', windowMs: 72 * HOUR_MS, soonMs: 18 * HOUR_MS },
  { stage: 'final14', label: 'Final report', windowMs: 14 * DAY_MS, soonMs: 3 * DAY_MS },
];

/** The three bars for one clock. `now` is epoch milliseconds. `submissions` are the stages a person marked as sent. */
export function deadlineBars(clock: Clock, now: number, submissions?: Submissions): DeadlineBar[] {
  return STAGES.map(({ stage, label, windowMs, soonMs }) => {
    const dueAt = clock.deadlines[stage];
    const submission = submissions?.[stage];
    if (!dueAt) return { stage, label, state: submission ? 'submitted' : 'pending', elapsed: 0, ...(submission ? { submission } : {}) };
    const due = parseUtcIso(dueAt, `${stage} deadline`);
    const remainingMs = due - now;
    const elapsed = Math.min(1, Math.max(0, 1 - remainingMs / windowMs));
    const state: DeadlineState = submission ? 'submitted' : remainingMs <= 0 ? 'passed' : remainingMs <= soonMs ? 'due-soon' : 'open';
    return { stage, label, dueAt, state, elapsed, remainingMs, ...(submission ? { submission } : {}) };
  });
}

/** How many of the bars have passed (for the summary strip). */
export const passedCount = (bars: DeadlineBar[]): number => bars.filter((b) => b.state === 'passed').length;

/**
 * How long ago a clock time was, for the screen only (`now` is injected; it never dates
 * evidence). Undefined when the time is in the future or cannot be read.
 */
export function msSince(at: string, now: number): number | undefined {
  const ms = now - Date.parse(at);
  return ms >= 0 ? ms : undefined;
}
