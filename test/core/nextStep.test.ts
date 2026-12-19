import { describe, expect, it } from 'vitest';
import { nextStep, type NextStepInput } from '../../src/core/nextStep';

const clock = {
  at: '2026-12-08T10:00:00.000Z',
  approximate: false,
  deadlines: { ew24: '2026-12-09T10:00:00.000Z', notif72: '2026-12-11T10:00:00.000Z' },
};
const sent = { at: '2026-12-09T09:00:00.000Z', by: 'u1' };
const base: NextStepInput = { arguable: clock, started: clock, missing: [], unreviewed: 0 };
const now = Date.parse('2026-12-19T00:00:00.000Z');

describe('nextStep: the one thing to do now (G-12.1)', () => {
  it('asks for nothing while the evidence is incomplete', () => {
    const step = nextStep({ missing: ['affects'], unreviewed: 0 }, now);
    expect(step.id).toBe('wait');
    expect(step.detail).toContain('affects your product');
  });

  // G-14.2: in the parts list and under attack, but nobody has written it down. That is not "nothing to do".
  it('asks to raise a flaw that only nobody has mentioned', () => {
    const step = nextStep({ missing: ['internalMention'], unreviewed: 2 }, now);
    expect(step).toMatchObject({ id: 'raise', title: 'Raise this with your team' });
    expect(step.detail).toContain('nobody');
    expect(nextStep({ missing: ['internalMention', 'exploited'], unreviewed: 0 }, now).id).toBe('wait');
  });

  it('asks to check unreviewed proof before the clock is started', () => {
    expect(nextStep({ ...base, started: undefined, unreviewed: 2 }, now)).toMatchObject({ id: 'review', title: 'Check the 2 pieces of proof' });
    expect(nextStep({ ...base, started: undefined, unreviewed: 1 }, now).title).toBe('Check 1 piece of proof');
  });

  it('asks to start the clock once everything is checked', () => {
    expect(nextStep({ ...base, started: undefined }, now).id).toBe('start');
  });

  it('then the early warning, the notification, the fix date and the final report, in order', () => {
    expect(nextStep(base, now)).toMatchObject({ id: 'ew24', dueAt: clock.deadlines.ew24, passed: true });
    expect(nextStep({ ...base, submissions: { ew24: sent } }, now).id).toBe('notif72');
    const both = { ew24: sent, notif72: sent };
    expect(nextStep({ ...base, submissions: both }, now).id).toBe('fix-date');
    const fixed = { ...clock, deadlines: { ...clock.deadlines, final14: '2026-12-28T00:00:00.000Z' } };
    expect(nextStep({ ...base, arguable: fixed, submissions: both }, now)).toMatchObject({ id: 'final14', passed: false });
    expect(nextStep({ ...base, arguable: fixed, submissions: { ...both, final14: sent } }, now).id).toBe('done');
  });

  it('counts from the started clock when there is no arguable clock', () => {
    expect(nextStep({ ...base, arguable: undefined, missing: ['affects'] }, now).id).toBe('ew24');
  });
});
