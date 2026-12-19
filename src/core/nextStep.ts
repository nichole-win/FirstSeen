/**
 * The one thing to do now on a case (goal G-12.1), for people who do not know the CRA.
 *
 * A fixed list of rules, checked in order. No model, no network, no `Date.now()`:
 * `now` is injected and only says whether a deadline is already behind us.
 * The words describe the next task; they never say anybody "was aware" or is late in law.
 */
import type { Clock, ClockPart } from './clocks';
import type { Submissions } from './deadlines';

export interface NextStepInput {
  arguable?: Clock;
  started?: Clock;
  /** Which kinds of evidence the arguable clock is still missing. */
  missing: ClockPart[];
  /** Evidence nobody has accepted or rejected yet. */
  unreviewed: number;
  submissions?: Submissions;
}

export interface NextStep {
  id: 'wait' | 'raise' | 'review' | 'start' | 'ew24' | 'notif72' | 'fix-date' | 'final14' | 'done';
  title: string;
  detail: string;
  /** When the report in this step falls due, and whether that time is behind us. */
  dueAt?: string;
  passed?: boolean;
}

const MISSING: Record<ClockPart, string> = {
  internalMention: 'somebody in your team wrote the flaw down',
  affects: 'it affects your product',
  exploited: 'attackers are using it',
};

const REPORTS = [
  { id: 'ew24', title: 'Send the 24-hour early warning' },
  { id: 'notif72', title: 'Send the 72-hour notification' },
] as const;

const SEND = 'FirstSeen drafts it from the evidence. You send it yourself, then mark it as sent.';

export function nextStep(input: NextStepInput, now: number): NextStep {
  const { arguable, started, unreviewed, submissions } = input;
  const due = (at: string) => ({ dueAt: at, passed: Date.parse(at) <= now });

  if (!arguable && !started) {
    // It affects the product and it is being attacked; the only thing missing is a person writing about it.
    if (input.missing.length === 1 && input.missing[0] === 'internalMention') {
      const detail = 'Evidence suggests it affects your product and is being attacked, but FirstSeen found nobody in your team writing about it. Open a Jira issue with its CVE number, then scan again.';
      return { id: 'raise', title: 'Raise this with your team', detail };
    }
    return { id: 'wait', title: 'Nothing to do yet', detail: `FirstSeen has not yet seen that ${input.missing.map((m) => MISSING[m]).join(', or that ')}.` };
  }
  if (!started) {
    if (unreviewed > 0) {
      const title = unreviewed === 1 ? 'Check 1 piece of proof' : `Check the ${unreviewed} pieces of proof`;
      return { id: 'review', title, detail: 'Accept what is right and reject what is not. Then start the awareness clock.' };
    }
    return { id: 'start', title: 'Say that you know', detail: 'Starting the awareness clock records this moment. It cannot be undone.' };
  }

  // The evidence clock is the careful one to plan by; without it, the started clock.
  const clock = arguable ?? started;
  for (const report of REPORTS) {
    if (!submissions?.[report.id]) return { ...report, detail: SEND, ...due(clock.deadlines[report.id]) };
  }
  if (!submissions?.final14) {
    const final = clock.deadlines.final14;
    if (!final) return { id: 'fix-date', title: 'Enter the date your fix is available', detail: 'The final report is due 14 days after it.' };
    return { id: 'final14', title: 'Send the final report', detail: SEND, ...due(final) };
  }
  return { id: 'done', title: 'All three reports are marked as sent', detail: 'Keep the evidence file from the report tab for your records.' };
}
