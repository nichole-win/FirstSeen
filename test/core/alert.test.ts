// When a case deserves a Jira issue and what the issue says (G-18.1).
import { describe, expect, it } from 'vitest';
import { alertKind, alertText, wouldHaveTold } from '../../src/core/alert';
import { computeClocks } from '../../src/core/clocks';
import { evidenceFromText } from '../../src/core/ladder';
import { sampleCases, sampleDetail } from '../../src/resolvers/sample';

const CVE = 'CVE-2026-99001';
const clock = sampleDetail().clocks.arguable!; // 8 Dec 10:00
const before = Date.parse('2026-12-08T10:05:00.000Z');
const after = Date.parse('2026-12-10T00:00:00.000Z');

describe('alertKind', () => {
  it('asks for an issue when the 24 hours run, or when only a person is missing', () => {
    const [done, running, unnoticed] = sampleCases();
    expect(alertKind(done!.clocks)).toBeUndefined(); // a person already said "we know"
    expect(alertKind(running!.clocks)).toBe('clock');
    expect(alertKind(unnoticed!.clocks)).toBe('raise');
    expect(alertKind({ missing: ['affects'] })).toBeUndefined();
    expect(alertKind({ missing: ['internalMention', 'affects'] })).toBeUndefined();
  });
});

describe('alertText', () => {
  it('puts the deadline in the summary and in the due date', () => {
    const t = alertText({ cveId: CVE, productName: 'Gateway', arguable: clock }, before);
    expect(t.summary).toBe(`Early warning due 9 Dec 2026, 10:00 UTC: ${CVE} in Gateway`);
    expect(t.dueDate).toBe('2026-12-09');
  });
  it('says overdue, without a due date in the past', () => {
    const t = alertText({ cveId: CVE, productName: 'Gateway', arguable: clock }, after);
    expect(t.summary).toMatch(/^Early warning overdue/);
    expect(t.dueDate).toBeUndefined();
  });
  it('keeps the summary within Jira’s limit and on one line', () => {
    const t = alertText({ cveId: CVE, productName: `A\n${'x'.repeat(300)}`, arguable: clock }, before);
    expect(t.summary.length).toBeLessThanOrEqual(255);
    expect(t.summary).not.toMatch(/\n/);
  });
  it('counts as a mention but never as proof of attacks', () => {
    for (const t of [alertText({ cveId: CVE, productName: 'G', arguable: clock }, before), alertText({ cveId: CVE, productName: 'G', arguable: clock }, after), alertText({ cveId: CVE, productName: 'G' }, before)]) {
      for (const text of [t.summary, ...t.lines, [t.summary, ...t.lines].join('\n')]) {
        const { evidence } = evidenceFromText(text, { productKey: 'g', source: 'jira-issue', ref: { url: '/browse/A-1', issueKey: 'A-1' }, observedAt: '2026-12-08T10:05:00.000Z' });
        expect(evidence.filter((e) => e.kind !== 'MENTIONED')).toEqual([]);
      }
    }
  });
  it('never claims legal awareness', () => {
    const all = JSON.stringify([alertText({ cveId: CVE, productName: 'G', arguable: clock }, after), alertText({ cveId: CVE, productName: 'G' }, after)]);
    expect(all).toContain('Evidence suggests');
    expect(all).not.toMatch(/legally|were aware/i);
  });
});

describe('wouldHaveTold', () => {
  it('is minutes after a change on the site, and a day after a public list', () => {
    expect(wouldHaveTold(sampleDetail().clocks)).toEqual({ at: clock.at, within: 'minutes' });
    const e = sampleDetail().evidence.map((x) => (x.source === 'kev' ? { ...x, observedAt: '2026-12-10T00:00:00.000Z' } : x)).filter((x) => x.kind !== 'EXPLOITED' || x.source === 'kev');
    expect(wouldHaveTold(computeClocks(e, {}))).toEqual({ at: '2026-12-10T00:00:00.000Z', within: 'day' });
    expect(wouldHaveTold(computeClocks([], {}))).toBeUndefined();
  });
});
