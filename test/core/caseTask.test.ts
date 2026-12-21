import { describe, expect, it } from 'vitest';
import { caseTask } from '../../src/core/caseTask';
import { formatDurationLong } from '../../src/core/duration';
import { sampleCases, sampleDetail, sampleMoments } from '../../src/resolvers/sample';

const H = 3_600_000;
const asInput = (d: ReturnType<typeof sampleDetail>) => ({ arguable: d.clocks.arguable, started: d.clocks.started, missing: d.clocks.missing, unreviewed: d.unreviewed, submissions: d.submissions });

describe('caseTask', () => {
  const [story, waiting, quiet] = sampleCases() as [ReturnType<typeof sampleDetail>, ReturnType<typeof sampleDetail>, ReturnType<typeof sampleDetail>];

  it('names the report to send and says it is overdue', () => {
    expect(caseTask(asInput(story), Date.parse('2026-12-20T00:00:00Z'))).toEqual({ text: 'Send early warning', time: 'overdue', tone: 'late' });
  });
  it('gives proof checking the early warning deadline', () => {
    const at = Date.parse(waiting.clocks.arguable!.at);
    expect(caseTask(asInput(waiting), at + 20 * H)).toEqual({ text: 'Check 2 proofs', time: '4h 0m left', tone: 'soon' });
    expect(caseTask({ ...asInput(waiting), unreviewed: 1 }, at + 20 * H).text).toBe('Check 1 proof');
  });
  it('asks to tell the team when nobody has written about it', () => {
    expect(caseTask(asInput(quiet), Date.parse('2026-12-20T00:00:00Z'))).toEqual({ text: 'Tell your team', tone: 'soon' });
  });
  it('is calm when all reports are sent', () => {
    const at = { at: '2026-12-12T00:00:00.000Z', by: 'x' };
    expect(caseTask({ ...asInput(story), submissions: { ew24: at, notif72: at, final14: at } }, 0)).toEqual({ text: 'All reports sent', tone: 'calm' });
  });
});

describe('formatDurationLong', () => {
  it('writes whole words and leaves out empty parts', () => {
    expect(formatDurationLong(76 * H)).toBe('3 days 4 hours');
    expect(formatDurationLong(25 * H)).toBe('1 day 1 hour');
    expect(formatDurationLong(48 * H)).toBe('2 days');
    expect(formatDurationLong(3 * H + 35 * 60_000)).toBe('3 hours 35 min');
    expect(formatDurationLong(0)).toBe('0 min');
  });
});

describe('sampleMoments (the opening question)', () => {
  it('has exactly one answer, and it is the arguable clock the real code computes', () => {
    const right = sampleMoments().filter((m) => m.right);
    expect(right.map((m) => m.at)).toEqual([sampleDetail().clocks.arguable!.at]);
  });
  it('is in time order and ends with the moment a person said so', () => {
    const at = sampleMoments().map((m) => m.at);
    expect([...at].sort()).toEqual(at);
    expect(at.at(-1)).toBe(sampleDetail().clocks.started!.at);
  });
});
