/**
 * Being told in time (goal G-18.1): when a case deserves a Jira issue, and what that issue says.
 *
 * Pure code: `now` is injected and only decides whether a deadline is already behind us.
 *
 * The issue FirstSeen opens is itself something written down in the organisation's own Jira, so
 * the scan reads it like any other issue and it counts as a mention. It is never hidden from the
 * clock. For the same reason its text must not contain wording the exploitation rule looks for:
 * FirstSeen may not create its own proof of attacks (checked in the tests).
 */
import type { Clock, ClockPart, ClockResult } from './clocks';

/** `clock`: the 24 hours are running. `raise`: affected and attacked, but nobody has written about it. */
export type AlertKind = 'clock' | 'raise';

export function alertKind(clocks: { arguable?: Clock; started?: Clock; missing: ClockPart[] }): AlertKind | undefined {
  if (clocks.started) return undefined; // a person already said "we know"
  if (clocks.arguable) return 'clock';
  return clocks.missing.length === 1 && clocks.missing[0] === 'internalMention' ? 'raise' : undefined;
}

export interface AlertText {
  summary: string;
  /** One paragraph each. */
  lines: string[];
  /** YYYY-MM-DD (UTC) for Jira's due date field, only while it is still ahead. */
  dueDate?: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 2026-12-09T10:00:00.000Z -> "9 Dec 2026, 10:00 UTC" */
const utc = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}, ${iso.slice(11, 16)} UTC`;

export function alertText(input: { cveId: string; productName: string; arguable?: Clock }, now: number): AlertText {
  const { cveId, productName, arguable } = input;
  // A summary may hold 255 characters and no line breaks.
  const name = productName.replace(/\s+/g, ' ').trim().slice(0, 100);
  const close = 'Check the proof in FirstSeen (Apps > FirstSeen) and write down what you find. Opened by FirstSeen. Not legal advice.';
  if (!arguable) {
    return {
      summary: `Check today: ${cveId} in ${name}`,
      lines: [
        `Evidence suggests ${name} has this flaw and that attackers are using it. Nobody in your team has written about it yet.`,
        'This issue writes it down, so in FirstSeen the 24 hours of the EU Cyber Resilience Act count from the moment it was created.',
        close,
      ],
    };
  }
  const { ew24, notif72 } = arguable.deadlines;
  const passed = Date.parse(ew24) <= now;
  return {
    summary: passed ? `Early warning overdue: ${cveId} in ${name}` : `Early warning due ${utc(ew24)}: ${cveId} in ${name}`,
    lines: [
      `Evidence suggests your team could have known about ${cveId} in ${name} since ${utc(arguable.at)}.`,
      `Counting from then, the EU Cyber Resilience Act early warning ${passed ? 'was' : 'is'} due ${utc(ew24)} and the notification ${Date.parse(notif72) <= now ? 'was' : 'is'} due ${utc(notif72)}.`,
      close,
    ],
    ...(passed ? {} : { dueDate: ew24.slice(0, 10) }),
  };
}

/**
 * Looking back: when would FirstSeen have opened the issue, had it been watching? Jira and
 * Confluence changes arrive as events (minutes); the public lists are read once a day.
 */
export function wouldHaveTold(clocks: ClockResult): { at: string; within: 'minutes' | 'day' } | undefined {
  if (!clocks.arguable || !clocks.decidedBy) return undefined;
  const source = clocks.firsts[clocks.decidedBy]?.source;
  const within = source === 'kev' || source === 'euvd' || source === 'osv' ? 'day' : 'minutes';
  return { at: clocks.arguable.at, within };
}
