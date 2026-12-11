// Tests for src/adapters/jira.ts (G-2.2a/b) using a fake client with real response shapes.
import { describe, expect, it } from 'vitest';
import { buildJql, evidenceFromIssue, searchPage, type JiraChange, type JiraClient, type JiraComment, type JiraIssue } from '../../src/adapters/jira';
import type { AdfNode } from '../../src/core/cve';

const CVE = 'CVE-2026-48710';
const adf = (text: string): AdfNode => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });

function issue(over: Partial<JiraIssue['fields']> = {}): JiraIssue {
  return { key: 'FSDEMO-2', fields: { summary: 'Upgrade backend', description: adf('nothing here'), created: '2026-12-06T13:00:00.000-0500', creator: { displayName: 'Manager' }, ...over } };
}
function client(parts: { comments?: JiraComment[]; changes?: JiraChange[]; pages?: JiraIssue[][] } = {}): JiraClient & { calls: string[] } {
  const calls: string[] = [];
  const { comments = [], changes = [], pages = [[issue()]] } = parts;
  return {
    calls,
    async searchIssues(_jql, token) {
      calls.push(`search ${token ?? 'first'}`);
      const i = token ? Number(token) : 0;
      return { issues: pages[i] ?? [], nextPageToken: i + 1 < pages.length ? String(i + 1) : undefined };
    },
    async getIssue(k) {
      return pages.flat().find((i) => i.key === k);
    },
    async getComments(_k, startAt) {
      calls.push(`comments ${startAt}`);
      return { comments: comments.slice(startAt, startAt + 2), total: comments.length };
    },
    async getChangelog(_k, startAt) {
      calls.push(`changelog ${startAt}`);
      return { values: changes.slice(startAt, startAt + 2), total: changes.length };
    },
  };
}
const comment = (id: string, text: string, created = '2026-12-07T09:00:00.000-0500', updated = created): JiraComment => ({ id, author: { displayName: 'Engineer' }, body: adf(text), created, updated });
const descChange = (id: string, from: string, to: string, created: string): JiraChange => ({ id, author: { displayName: 'Engineer' }, created, items: [{ field: 'description', fromString: from, toString: to }] });
const kinds = (r: { evidence: { cveId: string; kind: string; source: string; observedAt: string }[] }) => r.evidence.map((e) => `${e.cveId}:${e.kind}:${e.source}@${e.observedAt}`);

describe('buildJql and searchPage', () => {
  it('searches CVE and EUVD words in the given projects, oldest first', () => {
    expect(buildJql(['FSDEMO', 'MY_PROJ'])).toBe('project in (FSDEMO, MY_PROJ) AND (text ~ "CVE*" OR text ~ "EUVD*") ORDER BY created ASC');
  });
  it('rejects odd project keys and an empty list', () => {
    expect(() => buildJql(['FS OR 1=1'])).toThrow(/invalid Jira project key/);
    expect(() => buildJql(['fsdemo'])).toThrow();
    expect(() => buildJql([])).toThrow(/no Jira project/);
  });
  it('hands back the page token so a scan can resume', async () => {
    const c = client({ pages: [[issue()], [issue({ summary: 'b' })]] });
    const first = await searchPage(c, ['FSDEMO']);
    expect(first.nextPageToken).toBe('1');
    expect((await searchPage(c, ['FSDEMO'], first.nextPageToken)).nextPageToken).toBeUndefined();
  });
});

describe('dating by history', () => {
  it('an id in the original description is dated by the issue creation, in UTC', async () => {
    const i = issue({ description: adf(`Check ${CVE} in the backend.`) });
    const r = await evidenceFromIssue(client(), i, 'th-200');
    expect(kinds(r)).toEqual([`${CVE}:MENTIONED:jira-issue@2026-12-06T18:00:00.000Z`]);
    expect(r.evidence[0]).toMatchObject({ actor: 'Manager', ref: { url: '/browse/FSDEMO-2', issueKey: 'FSDEMO-2' }, basis: 'direct' });
  });

  it('stores the issue summary as a readable source title, without changing the evidence id', async () => {
    const i = issue({ description: adf(`Check ${CVE}.`) });
    const r = await evidenceFromIssue(client(), i, 'th-200');
    expect(r.evidence[0]!.ref.title).toBe(i.fields.summary?.slice(0, 120));
    expect(r.evidence[0]!.id).not.toContain(i.fields.summary ?? '\0');
  });

  it('an id added by a later description edit is dated by that edit, not the creation', async () => {
    // The real seed story: created without the id, edited on day 6.
    const i = issue({ description: adf(`Now includes ${CVE}.`) });
    const changes = [descChange('100', 'Upgrade backend.', `Now includes ${CVE}.`, '2026-12-06T14:04:41.953-0500')];
    const r = await evidenceFromIssue(client({ changes }), i, 'th-200');
    expect(kinds(r)).toEqual([`${CVE}:MENTIONED:jira-desc-change@2026-12-06T19:04:41.953Z`]);
    expect(r.evidence[0]!.ref).toMatchObject({ changeId: '100' });
    expect(r.evidence[0]!.actor).toBe('Engineer');
  });

  it('an id that was in the original but later removed is still found (history, not just current text)', async () => {
    const i = issue({ description: adf('cleaned up') });
    const changes = [descChange('100', `Was ${CVE} affected?`, 'cleaned up', '2026-12-07T10:00:00.000-0500')];
    expect(kinds(await evidenceFromIssue(client({ changes }), i, 'th-200'))).toEqual([`${CVE}:MENTIONED:jira-issue@2026-12-06T18:00:00.000Z`]);
  });

  it('later edits that keep the id do not create more mentions, but new exploitation wording does', async () => {
    const i = issue({ description: adf(`${CVE} is actively exploited in the wild.`) });
    const changes = [
      descChange('1', `See ${CVE}.`, `See ${CVE} please.`, '2026-12-06T15:00:00.000-0500'),
      descChange('2', `See ${CVE} please.`, `${CVE} is actively exploited in the wild.`, '2026-12-07T15:00:00.000-0500'),
    ];
    expect(kinds(await evidenceFromIssue(client({ changes }), i, 'th-200'))).toEqual([
      `${CVE}:MENTIONED:jira-issue@2026-12-06T18:00:00.000Z`,
      `${CVE}:EXPLOITED:jira-desc-change@2026-12-07T20:00:00.000Z`,
    ]);
  });

  it('reads the summary history the same way', async () => {
    const i = issue({ summary: `Fix ${CVE}` });
    const changes: JiraChange[] = [{ id: '5', created: '2026-12-08T09:00:00.000+0100', items: [{ field: 'summary', fromString: 'Fix it', toString: `Fix ${CVE}` }] }];
    expect(kinds(await evidenceFromIssue(client({ changes }), i, 'th-200'))).toEqual([`${CVE}:MENTIONED:jira-desc-change@2026-12-08T08:00:00.000Z`]);
  });

  it('ignores changes to other fields', async () => {
    const changes: JiraChange[] = [{ id: '6', created: '2026-12-08T09:00:00.000+0100', items: [{ field: 'status', fromString: 'To Do', toString: CVE }] }];
    expect(kinds(await evidenceFromIssue(client({ changes }), issue(), 'th-200'))).toEqual([]);
  });
});

describe('comments', () => {
  it('dates each comment by its created time and links its id', async () => {
    const comments = [comment('84907', `Is this our version? ${CVE}`), comment('84908', 'no id here')];
    const r = await evidenceFromIssue(client({ comments }), issue(), 'th-200');
    expect(kinds(r)).toEqual([`${CVE}:MENTIONED:jira-comment@2026-12-07T14:00:00.000Z`]);
    expect(r.evidence[0]!.ref).toMatchObject({ commentId: '84907', issueKey: 'FSDEMO-2' });
  });

  it('marks an edited comment inferred, because Jira keeps no comment history', async () => {
    const comments = [comment('1', `see ${CVE}`, '2026-12-07T09:00:00.000-0500', '2026-12-09T09:00:00.000-0500')];
    const r = await evidenceFromIssue(client({ comments }), issue(), 'th-200');
    expect(r.evidence[0]).toMatchObject({ basis: 'inferred', observedAt: '2026-12-07T14:00:00.000Z' });
  });

  it('reads exploitation wording in a comment', async () => {
    const comments = [comment('1', `${CVE} is being actively exploited.`)];
    expect(kinds(await evidenceFromIssue(client({ comments }), issue(), 'th-200')).sort()).toEqual([
      `${CVE}:EXPLOITED:jira-comment@2026-12-07T14:00:00.000Z`,
      `${CVE}:MENTIONED:jira-comment@2026-12-07T14:00:00.000Z`,
    ]);
  });

  it('follows pages of comments and changes', async () => {
    const comments = Array.from({ length: 5 }, (_, n) => comment(String(n), n === 4 ? `last ${CVE}` : 'x'));
    const c = client({ comments });
    const r = await evidenceFromIssue(c, issue(), 'th-200');
    expect(r.evidence).toHaveLength(1);
    expect(c.calls.filter((x) => x.startsWith('comments'))).toEqual(['comments 0', 'comments 2', 'comments 4']);
  });
});

describe('other behaviour', () => {
  it('does not match look-alikes and passes EUVD ids through the alias resolver', async () => {
    const comments = [comment('1', 'CVE-2026-48710000 and EUVD-2026-5555 and EUVD-2026-6666')];
    const r = await evidenceFromIssue(client({ comments }), issue(), 'th-200', (id) => (id === 'EUVD-2026-5555' ? CVE : undefined));
    expect(r.evidence.map((e) => e.cveId)).toEqual([CVE]);
    expect(r.unresolved).toEqual(['EUVD-2026-6666']);
  });

  it('refuses a source time without a zone instead of guessing', async () => {
    await expect(evidenceFromIssue(client(), issue({ created: '2026-12-06T13:00:00' }), 'th-200')).rejects.toThrow(/zone/);
  });

  it('carries the product key on every item', async () => {
    const r = await evidenceFromIssue(client({ comments: [comment('1', CVE)] }), issue(), 'th-200');
    expect(r.evidence.every((e) => e.productKey === 'th-200')).toBe(true);
  });
});
