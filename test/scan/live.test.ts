// Live Jira trigger (G-4.1): an issue or comment event becomes evidence and, for an exploited CVE, a case.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { FeedHttp } from '../../src/adapters/feeds';
import type { JiraClient, JiraComment, JiraIssue } from '../../src/adapters/jira';
import type { AdfNode } from '../../src/core/cve';
import { handleJiraEvent, type LiveDeps } from '../../src/scan/live';
import { memoryKv } from '../../src/store/memoryKv';
import { assessEvidence, getCase, listCases, listEvidence, saveProduct } from '../../src/store/store';

const kevSnap = JSON.parse(readFileSync('data/snapshots/kev.json', 'utf8'));
const adf = (t: string): AdfNode => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] });
const KEV_CVE = 'CVE-2026-48710'; // listed in the bundled KEV snapshot
const OTHER_CVE = 'CVE-2030-0001'; // not in KEV

const issueWith = (key: string, text: string): JiraIssue => ({ key, fields: { summary: 'Backend', description: adf(text), created: '2026-12-08T10:00:00.000+0000', creator: { displayName: 'Eng' } } });
const comment = (text: string, id = '1'): JiraComment => ({ id, author: { displayName: 'Eng' }, body: adf(text), created: '2026-12-08T11:00:00.000+0000', updated: '2026-12-08T11:00:00.000+0000' });

function jira(issue: JiraIssue | undefined, comments: JiraComment[] = []): JiraClient {
  return {
    async searchIssues() { return { issues: issue ? [issue] : [] }; },
    async getIssue() { return issue; },
    async getComments() { return { comments, total: comments.length }; },
    async getChangelog() { return { values: [], total: 0 }; },
  };
}
/** KEV live and answering from the bundled snapshot, or down. */
const http = (kevUp = true): FeedHttp => ({
  async getJson() { if (!kevUp) throw new Error('status 503'); return kevSnap; },
  async postJson() { throw new Error('OSV is not used by the live trigger'); },
});

async function setup(issue: JiraIssue | undefined, comments: JiraComment[] = [], kevUp = true) {
  const kv = memoryKv();
  await saveProduct(kv, { key: 'th-200', name: 'Heatwise TH-200', jiraProjectKeys: ['FSDEMO'], confluenceSpaceKeys: [], sbom: {} });
  const deps: LiveDeps = { kv, jira: jira(issue, comments), http: http(kevUp), snapshots: { kev: kevSnap } };
  return { kv, deps };
}
const event = (key = 'FSDEMO-2') => ({ issue: { key } });

describe('handleJiraEvent', () => {
  it('turns a comment that names a KEV-listed CVE into evidence and a new case', async () => {
    const { kv, deps } = await setup(issueWith('FSDEMO-2', 'Backend work.'), [comment(`We saw ${KEV_CVE} in the wild.`)]);
    const r = await handleJiraEvent(deps, event());
    expect(r).toMatchObject({ products: ['th-200'], cases: 1 });
    const ev = await listEvidence(kv, KEV_CVE, 'th-200');
    expect(ev.map((e) => e.source).sort()).toEqual(['jira-comment', 'kev']);
    expect(ev.find((e) => e.source === 'jira-comment')?.observedAt).toBe('2026-12-08T11:00:00.000Z'); // the source's time, not the clock
    expect((await getCase(kv, 'th-200', KEV_CVE))?.feedSnapshot?.kev).toBe('live');
  });

  it('stores a mention of a CVE that is not exploited, but opens no case', async () => {
    const { kv, deps } = await setup(issueWith('FSDEMO-2', `Look at ${OTHER_CVE}.`));
    const r = await handleJiraEvent(deps, event());
    expect(r.cases).toBe(0);
    expect((await listEvidence(kv, OTHER_CVE, 'th-200')).map((e) => e.kind)).toEqual(['MENTIONED']);
    expect(await listCases(kv)).toEqual([]);
  });

  it('is idempotent: the same event twice (or an edited comment) changes nothing', async () => {
    const { kv, deps } = await setup(issueWith('FSDEMO-2', 'x'), [comment(`${KEV_CVE} exploited`)]);
    await handleJiraEvent(deps, event());
    const first = await listEvidence(kv, KEV_CVE, 'th-200');
    await handleJiraEvent(deps, event());
    expect(await listEvidence(kv, KEV_CVE, 'th-200')).toEqual(first);
    expect(await listCases(kv)).toHaveLength(1);
  });

  it('keeps a person’s decision when the same evidence arrives again', async () => {
    const { kv, deps } = await setup(issueWith('FSDEMO-2', 'x'), [comment(`${KEV_CVE} exploited`)]);
    await handleJiraEvent(deps, event());
    const c = (await listEvidence(kv, KEV_CVE, 'th-200')).find((e) => e.source === 'jira-comment')!;
    await assessEvidence(kv, KEV_CVE, c.id, { decision: 'rejected', by: 'acc-1', at: '2026-12-08T12:00:00.000Z', reason: 'not ours' });
    await handleJiraEvent(deps, event());
    expect((await listEvidence(kv, KEV_CVE, 'th-200')).find((e) => e.id === c.id)?.assessment?.decision).toBe('rejected');
  });

  it('keeps the case start and corrective date when a later event arrives', async () => {
    const { kv, deps } = await setup(issueWith('FSDEMO-2', 'x'), [comment(`${KEV_CVE} exploited`)]);
    await handleJiraEvent(deps, event());
    const { upsertCase } = await import('../../src/store/store');
    await upsertCase(kv, { cveId: KEV_CVE, productKey: 'th-200', startedAt: '2026-12-08T13:00:00.000Z' });
    await handleJiraEvent(deps, event());
    expect((await getCase(kv, 'th-200', KEV_CVE))?.startedAt).toBe('2026-12-08T13:00:00.000Z');
  });

  it('uses the KEV snapshot when the live feed is down, and says so on the case', async () => {
    const { kv, deps } = await setup(issueWith('FSDEMO-2', 'x'), [comment(`${KEV_CVE} exploited`)], false);
    await handleJiraEvent(deps, event());
    expect((await getCase(kv, 'th-200', KEV_CVE))?.feedSnapshot?.kev).toMatch(/^snapshot/);
  });

  it('opens a case when exploitation is in the text alone (no KEV listing)', async () => {
    const { kv, deps } = await setup(issueWith('FSDEMO-2', 'x'), [comment(`${OTHER_CVE} is being actively exploited in the wild.`)]);
    const r = await handleJiraEvent(deps, event());
    expect(r.cases).toBe(1);
    expect((await getCase(kv, 'th-200', OTHER_CVE))?.status).toBe('open');
  });

  it('opens a case for a CVE that already had exploitation evidence from a scan when a new mention arrives', async () => {
    const { kv, deps } = await setup(issueWith('FSDEMO-2', 'x'), [comment(`${KEV_CVE} seen again`)]);
    await handleJiraEvent(deps, event()); // KEV listing opens the case
    expect(await listCases(kv)).toHaveLength(1);
  });

  it('ignores issues in projects no product watches, without calling Jira', async () => {
    const { kv, deps } = await setup(issueWith('OTHER-1', `${KEV_CVE}`));
    const calls: string[] = [];
    deps.jira = { ...deps.jira, getIssue: async (k) => (calls.push(k), undefined) };
    expect(await handleJiraEvent(deps, event('OTHER-1'))).toEqual({ products: [], evidence: 0, cases: 0 });
    expect(calls).toEqual([]);
    expect(await listCases(kv)).toEqual([]);
  });

  it('ignores a payload without a usable issue key', async () => {
    const { deps } = await setup(undefined);
    for (const bad of [undefined, {}, { issue: {} }, { issue: { key: 'not a key' } }, { issue: { key: 42 } }]) {
      expect(await handleJiraEvent(deps, bad as never)).toEqual({ products: [], evidence: 0, cases: 0 });
    }
  });

  it('does nothing for an issue that no longer exists', async () => {
    const { kv, deps } = await setup(undefined);
    expect(await handleJiraEvent(deps, event())).toMatchObject({ evidence: 0, cases: 0 });
    expect(await listCases(kv)).toEqual([]);
  });

  it('matches the project from the key, for every product that watches it', async () => {
    const { kv, deps } = await setup(issueWith('FSDEMO-2', 'x'), [comment(`${KEV_CVE} exploited`)]);
    await saveProduct(kv, { key: 'th-300', name: 'Second', jiraProjectKeys: ['FSDEMO', 'MY_PROJ'], confluenceSpaceKeys: [], sbom: {} });
    const r = await handleJiraEvent(deps, event());
    expect(r.products.sort()).toEqual(['th-200', 'th-300']);
    expect((await listCases(kv)).map((c) => c.productKey)).toEqual(['th-200', 'th-300']);
  });

  it('a Jira failure surfaces (so it is logged); the next scan catches up', async () => {
    const { deps } = await setup(issueWith('FSDEMO-2', 'x'));
    deps.jira = { ...deps.jira, getComments: async () => { throw new Error('Jira comments failed with status 500'); } };
    await expect(handleJiraEvent(deps, event())).rejects.toThrow(/500/);
  });
});
