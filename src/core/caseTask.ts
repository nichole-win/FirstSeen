/**
 * One line per case for the case list (goal G-17.1): the next task and how much time is left.
 *
 * It asks `nextStep`, so the list and the open case can never disagree. Pure: `now` is injected.
 */
import { formatDuration } from './duration';
import { nextStep, type NextStepInput } from './nextStep';

export interface CaseTask {
  text: string;
  /** Time left for this task, or "overdue". Absent when no deadline is running. */
  time?: string;
  tone: 'late' | 'soon' | 'calm';
}

const DAY = 24 * 3_600_000;

export function caseTask(input: NextStepInput, now: number): CaseTask {
  const step = nextStep(input, now);
  const proofs = input.unreviewed === 1 ? 'Check 1 proof' : `Check ${input.unreviewed} proofs`;
  const text = {
    wait: 'Waiting for evidence', raise: 'Tell your team', review: proofs, start: 'Say that you know',
    ew24: 'Send early warning', notif72: 'Send 72-hour report', 'fix-date': 'Enter the fix date', final14: 'Send final report', done: 'All reports sent',
  }[step.id];
  // Checking proof and saying "we know" both come before the early warning, so they share its deadline.
  const dueAt = step.dueAt ?? (step.id === 'review' || step.id === 'start' ? input.arguable?.deadlines.ew24 : undefined);
  if (!dueAt) return { text, tone: step.id === 'raise' ? 'soon' : 'calm' };
  const left = Date.parse(dueAt) - now;
  return left <= 0 ? { text, time: 'overdue', tone: 'late' } : { text, time: `${formatDuration(left)} left`, tone: left < DAY ? 'soon' : 'calm' };
}
