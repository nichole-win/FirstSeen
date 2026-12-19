import { describe, expect, it } from 'vitest';
// @ts-expect-error plain script module, no types
import { classify, firstMention, mentionTimes } from '../scripts/replay/classify.mjs';

const CVE = 'CVE-2021-44228';
const issue = (over: object = {}) => ({
  fields: { created: '2021-12-09T10:00:00.000+0000', summary: 'Upgrade log4j', description: null, comment: { comments: [] }, ...over },
  changelog: { histories: [] as object[] },
});

describe('replay classification', () => {
  it('dates an id present from the start by the issue creation', () => {
    expect(mentionTimes(issue({ description: `fix ${CVE}` }), CVE)).toEqual([Date.parse('2021-12-09T10:00:00Z')]);
  });
  it('dates an id added by an edit by that edit, not the creation', () => {
    const i = issue({ description: `now ${CVE}` });
    i.changelog.histories = [{ created: '2021-12-12T08:00:00.000+0000', items: [{ field: 'description', fromString: 'old', toString: `now ${CVE}` }] }];
    expect(mentionTimes(i, CVE)).toEqual([Date.parse('2021-12-12T08:00:00Z')]);
  });
  it('counts every comment that names the id and ignores look-alikes', () => {
    const i = issue({ comment: { comments: [{ created: '2021-12-11T00:00:00.000+0000', body: `${CVE}0 other` }, { created: '2021-12-13T00:00:00.000+0000', body: `see ${CVE}` }] } });
    expect(firstMention(mentionTimes(i, CVE))).toBe(Date.parse('2021-12-13T00:00:00Z'));
  });
  it('classifies against the listing date, with a two-day boundary for late', () => {
    const at = (s: string) => Date.parse(s);
    expect(classify([at('2021-12-09T23:59:59Z')], '2021-12-10')).toEqual({ cls: 'before', silent: true, lagDays: -1 / 86400 });
    expect(classify([at('2021-12-09T00:00:00Z'), at('2021-12-11T00:00:00Z')], '2021-12-10')).toMatchObject({ cls: 'before', silent: false });
    expect(classify([at('2021-12-11T23:59:59Z')], '2021-12-10').cls).toBe('around');
    expect(classify([at('2021-12-12T00:00:00Z')], '2021-12-10')).toMatchObject({ cls: 'late', silent: false, lagDays: 2 });
  });
});
