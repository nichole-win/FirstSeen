/**
 * The two clocks (SPEC 1.2 and 2.5, goal G-1.3).
 *
 *  - STARTED clock: when a human confirmed awareness in FirstSeen (or created the CRA case).
 *  - ARGUABLE clock: the earliest moment a regulator could argue the company "had the
 *    evidence":
 *
 *        arguableAt = max(firstInternalMentionAt, firstAffectsAt, firstExploitedAt)
 *
 *    All three must exist. In particular there is NO arguable clock until someone
 *    inside the company mentioned the CVE in Jira or Confluence: an SBOM that already
 *    listed the component plus an old public KEV date must not start it on their own.
 *  - GAP = startedAt - arguableAt (positive when the arguable clock started earlier).
 *
 * Pure functions only: no Forge, no network, and no `Date.now()`. The result is
 * "evidence suggests", never a legal verdict (SPEC 1.3).
 */
import { parseUtcIso } from './time';
import type { Evidence, Source } from './types';

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

/** The three facts the arguable clock needs, in the order we report them. */
export type ClockPart = 'internalMention' | 'affects' | 'exploited';
const PART_ORDER: ClockPart[] = ['internalMention', 'affects', 'exploited'];

/** Sources that count as "someone inside the company wrote this". */
const INTERNAL_SOURCES: ReadonlySet<Source> = new Set<Source>([
  'jira-issue',
  'jira-comment',
  'jira-desc-change',
  'confluence-version',
]);

/** CRA Art. 14 deadlines, all UTC ISO strings. */
export interface ClockDeadlines {
  /** Early warning: 24 hours after the clock starts. */
  ew24: string;
  /** Vulnerability notification: 72 hours after the clock starts. */
  notif72: string;
  /** Final report: 14 days after a corrective measure is available (same for both clocks). */
  final14?: string;
}

export interface Clock {
  /** UTC ISO time the clock started. */
  at: string;
  /**
   * True when the start time rests on day-precision evidence (KEV only gives a date),
   * so the true time is "on or after this, within that day". The UI says "on or before".
   */
  approximate: boolean;
  deadlines: ClockDeadlines;
}

/** The parts of a case the clocks need. */
export interface ClockCase {
  /** When a human confirmed awareness or created the CRA case. */
  startedAt?: string;
  /** When a corrective or mitigating measure became available. */
  correctiveAvailableAt?: string;
}

export interface ClockResult {
  /** Absent while any of the three parts is missing. */
  arguable?: Clock;
  /** Absent until the case has a `startedAt`. */
  started?: Clock;
  /** `started - arguable` in milliseconds; negative if the team started first. Only when both exist. */
  gapMs?: number;
  /** Which of the three parts have no usable evidence yet. */
  missing: ClockPart[];
  /** The part that was latest, i.e. the one that actually started the arguable clock. */
  decidedBy?: ClockPart;
  /** The earliest usable evidence for each part: what the UI links to. Present even if the clock is not. */
  firsts: Partial<Record<ClockPart, Evidence>>;
}

/** Which part of the clock does this evidence feed? */
function partOf(e: Evidence): ClockPart | undefined {
  if (e.kind === 'MENTIONED' && INTERNAL_SOURCES.has(e.source)) return 'internalMention';
  if (e.kind === 'AFFECTS_PRODUCT') return 'affects';
  if (e.kind === 'EXPLOITED') return 'exploited';
  return undefined; // ASSESSED items and mentions from feeds/SBOMs do not start a clock
}

interface Candidate {
  part: ClockPart;
  evidence: Evidence;
  time: number;
}

/** Earlier time first; on a tie an exact instant beats a day, then the id keeps it deterministic. */
function byEarliest(a: Candidate, b: Candidate): number {
  return (
    a.time - b.time ||
    Number(a.evidence.precision === 'day') - Number(b.evidence.precision === 'day') ||
    a.evidence.id.localeCompare(b.evidence.id)
  );
}

/** Build a clock starting at `time`, with its 24 h / 72 h / 14 day deadlines. */
function makeClock(time: number, approximate: boolean, correctiveAt: number | undefined): Clock {
  const iso = (ms: number) => new Date(ms).toISOString();
  return {
    at: iso(time),
    approximate,
    deadlines: {
      ew24: iso(time + 24 * HOUR_MS),
      notif72: iso(time + 72 * HOUR_MS),
      ...(correctiveAt === undefined ? {} : { final14: iso(correctiveAt + 14 * DAY_MS) }),
    },
  };
}

/**
 * Compute both clocks for ONE CVE and product.
 * `evidence` is everything stored for that pair; the order does not matter and the
 * input is not changed. Evidence a human rejected is excluded before anything else.
 * Throws if a time that is used is not a UTC ISO string.
 */
export function computeClocks(evidence: Evidence[], clockCase: ClockCase): ClockResult {
  const startedAt =
    clockCase.startedAt === undefined ? undefined : parseUtcIso(clockCase.startedAt, 'startedAt');
  const correctiveAt =
    clockCase.correctiveAvailableAt === undefined
      ? undefined
      : parseUtcIso(clockCase.correctiveAvailableAt, 'correctiveAvailableAt');

  // The earliest usable evidence for each part.
  const earliest = new Map<ClockPart, Candidate>();
  for (const e of evidence) {
    if (e.assessment?.decision === 'rejected') continue;
    const part = partOf(e);
    if (!part) continue;
    const candidate: Candidate = { part, evidence: e, time: parseUtcIso(e.observedAt, `observedAt of evidence ${e.id}`) };
    const current = earliest.get(part);
    if (!current || byEarliest(candidate, current) < 0) earliest.set(part, candidate);
  }

  const firsts: ClockResult['firsts'] = {};
  for (const part of PART_ORDER) {
    const c = earliest.get(part);
    if (c) firsts[part] = c.evidence;
  }
  const missing = PART_ORDER.filter((part) => !earliest.has(part));
  const result: ClockResult = { missing, firsts };

  if (startedAt !== undefined) result.started = makeClock(startedAt, false, correctiveAt);
  if (missing.length > 0) return result;

  // All three exist: the arguable clock starts at the latest of them.
  const candidates = PART_ORDER.map((part) => earliest.get(part) as Candidate);
  const latest = Math.max(...candidates.map((c) => c.time));
  const decisive = candidates.filter((c) => c.time === latest).sort(byEarliest)[0] as Candidate;

  // A day-precision item (KEV) happened somewhere within its UTC day. If that day could
  // reach past `latest`, the true latest time is uncertain, so the clock is approximate.
  const approximate = candidates.some((c) => c.evidence.precision === 'day' && c.time + DAY_MS > latest);

  result.arguable = makeClock(latest, approximate, correctiveAt);
  result.decidedBy = decisive.part;
  if (startedAt !== undefined) result.gapMs = startedAt - latest;
  return result;
}
