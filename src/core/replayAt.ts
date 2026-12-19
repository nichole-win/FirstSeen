/**
 * The time machine (goal G-9.2): what did the evidence show at a past moment `t`?
 *
 * It keeps only the evidence dated at or before `t` and runs the SAME clock code on it, so the
 * replay can never disagree with the case itself. Review decisions are today's: an item a person
 * rejected stays rejected at every moment.
 *
 * Pure: `t` is injected (it comes from the slider), no `Date.now()`.
 */
import { computeClocks, type ClockPart } from './clocks';
import { parseUtcIso } from './time';
import type { Evidence } from './types';

export interface ReplayState {
  /** Ids of the evidence that existed at `t`. */
  visible: Set<string>;
  /** Which parts of the arguable clock were still missing. */
  missing: ClockPart[];
  arguableAt?: string;
  /** Time left of the 24 h early warning at `t`; negative once it has passed. */
  earlyWarningLeftMs?: number;
  /** Had a person started the awareness clock by `t`? */
  started: boolean;
}

export function replayAt(evidence: Evidence[], startedAt: string | undefined, t: number): ReplayState {
  const seen = evidence.filter((e) => parseUtcIso(e.observedAt, `observedAt of evidence ${e.id}`) <= t);
  const clocks = computeClocks(seen, {});
  return {
    visible: new Set(seen.map((e) => e.id)),
    missing: clocks.missing,
    started: startedAt !== undefined && parseUtcIso(startedAt, 'startedAt') <= t,
    ...(clocks.arguable
      ? { arguableAt: clocks.arguable.at, earlyWarningLeftMs: parseUtcIso(clocks.arguable.deadlines.ew24, 'ew24') - t }
      : {}),
  };
}
