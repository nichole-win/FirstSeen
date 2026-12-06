// End to end (in memory) for the backfill scan, G-2.5: a fake site shaped like the demo story.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ConfluenceClient } from '../../src/adapters/confluence';
import type { FeedHttp } from '../../src/adapters/feeds';
import type { JiraChange, JiraClient, JiraComment, JiraIssue } from '../../src/adapters/jira';
import { computeClocks } from '../../src/core/clocks';
import type { AdfNode } from '../../src/core/cve';
import { ladderStatus } from '../../src/core/ladder';
import { beginScan, getProgress, MAX_ATTEMPTS, runStep, type ScanDeps, type ScanEvent } from '../../src/scan/scanner';
import { memoryKv } from '../../src/store/memoryKv';
import { assessEvidence, getCase, listCases, listEvidence, saveProduct } from '../../src/store/store';

const CVE = 'CVE-2026-48710';
const kevSnap = JSON.parse(readFileSync('data/snapshots/kev.json', 'utf8'));
const osvSnap = JSON.parse(readFileSync('data/snapshots/osv.json', 'utf8'));
const sbomText = readFileSync('test/fixtures/sbom-page-text.txt', 'utf8');
const sbomCode = sbomText.slice(sbomText.indexOf('{'));
const sbomBefore = JSON.stringify({ bomFormat: 'CycloneDX', components: JSON.parse(sbomCode).components.filter((c: { name: string }) => !['starlette', 'uvicorn'].includes(c.name)) });
const storage = (body: string) => `<p>intro</p><ac:structured-macro ac:name="code"><ac:plain-text-body><![CDATA[${body}]]></ac:plain-text-body></ac:structured-macro>`;
const para = (t: string) => `<p>${t}</p>`;
const adf = (t: string): AdfNode => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] });

/** Confluence pages: 1 = notes (mention v3, exploitation v7), 2 = SBOM (starlette added in v2), 3 = unrelated CVE mention only. */
const PAGES: Record<string, { title: string; bodies: string[]; days: number[] }> = {
  '1': { title: 'notes', days: [1, 2, 3, 4, 5, 6, 7, 8], bodies: ['notes', 'notes', para(`Digest: ${CVE} affects a library.`), para(`Digest: ${CVE} affects a library.`), para(`${CVE} again`), para(`${CVE} again`), para(`Partner report: ${CVE} is being actively exploited in the wild.`), para(`Partner report: ${CVE} is being actively exploited in the wild.`)] },
  '2': { title: 'SBOM', days: [1, 4], bodies: [storage(sbomBefore), storage(sbomCode)] },
  '3': { title: 'other', days: [2], bodies: [para('Mentions CVE-2030-0001 only.')] },
};
function confluence(opts: { failBody?: boolean } = {}): ConfluenceClient {
  return {
    async searchPages(cql) {
      const ids = cql.includes('"CVE"') ? ['1', '3'] : [];
      return { results: ids.map((id) => ({ id, title: PAGES[id]!.title })) };
    },
    async listVersions(id) {
      const p = PAGES[id]!;
      return { versions: p.bodies.map((_, i) => ({ number: i + 1, createdAt: `2026-12-${String(p.days[i]).padStart(2, '0')}T09:00:00.000Z` })) };
    },
    async getVersionBody(id, v) {
      if (opts.failBody) throw new Error('Confluence page body failed with status 503');
      return PAGES[id]!.bodies[v - 1]!;
    },
  };
}

const issue: JiraIssue = { key: 'FSDEMO-2', fields: { summary: 'Upgrade cloud backend', description: adf(`Check ${CVE} in the backend.`), created: '2026-12-05T10:00:00.000-0500', creator: { displayName: 'Manager' } } };
const comment: JiraComment = { id: '1', author: { displayName: 'Engineer' }, body: adf('Is this our version of starlette?'), created: '2026-12-06T10:00:00.000-0500', updated: '2026-12-06T10:00:00.000-0500' };
const changes: JiraChange[] = [{ id: '9', created: '2026-12-05T10:00:00.000-0500', items: [{ field: 'description', fromString: 'Check the backend.', toString: `Check ${CVE} in the backend.` }] }];
const jira = (issues: JiraIssue[] = [issue]): JiraClient => ({
  async searchIssues(_jql, token) {
    const i = token ? Number(token) : 0; // one issue per page
    return { issues: issues.slice(i, i + 1), nextPageToken: i + 1 < issues.length ? String(i + 1) : undefined };
  },
  async getIssue(key) { return issues.find((i) => i.key === key); },
  async getComments() { return { comments: [comment], total: 1 }; },
  async getChangelog() { return { values: changes, total: 1 }; },
});

const liveOsv = (): FeedHttp => ({
  async postJson(_u, body) {
    const queries = (body as { queries: { package: { purl: string } }[] }).queries;
    return { results: queries.map((q) => ({ vulns: (osvSnap.results.find((r: { purl: string }) => r.purl === q.package.purl)?.ids ?? []).map((id: string) => ({ id })) })) };
  },
  async getJson(url) {
    if (url.includes('/vulns/')) return osvSnap.vulns[decodeURIComponent(url.split('/vulns/')[1]!)];
    throw new Error('status 503'); // KEV is down: the snapshot must be used
  },
});

async function setup(over: Partial<ScanDeps> = {}) {
  const kv = memoryKv();
  await saveProduct(kv, { key: 'th-200', name: 'Heatwise TH-200', jiraProjectKeys: ['FSDEMO'], confluenceSpaceKeys: ['FSDEMO'], sbom: { pageId: '2' } });
  const deps: ScanDeps = { kv, jira: jira(), confluence: confluence(), http: liveOsv(), snapshots: { kev: kevSnap, osv: osvSnap }, ...over };
  return { kv, deps };
}
/** Run events until none are left, like the queue would (delays are ignored). */
async function drive(deps: ScanDeps, first?: ScanEvent) {
  const queue: ScanEvent[] = [first ?? (await beginScan(deps.kv, 'th-200'))];
  const seen: string[] = [];
  while (queue.length > 0 && seen.length < 100) {
    const event = queue.shift()!;
    seen.push(event.type);
    queue.push(...(await runStep(deps, event)).next);
  }
  return seen;
}

describe('a full scan of the demo site', () => {
  it('stores evidence from Jira, Confluence, the SBOM and KEV, and creates the case', async () => {
    const { kv, deps } = await setup();
    const steps = await drive(deps);
    expect(steps).toEqual(['sbom', 'jira', 'confluence', 'confluence', 'finish']);

    const evidence = await listEvidence(kv, CVE, 'th-200');
    const got = evidence.map((e) => `${e.kind}:${e.source}:${e.observedAt.slice(0, 10)}`).sort();
    expect(got).toEqual([
      'AFFECTS_PRODUCT:sbom:2026-12-04',
      'EXPLOITED:confluence-version:2026-12-07',
      'EXPLOITED:kev:2026-09-02',
      'MENTIONED:confluence-version:2026-12-03',
      'MENTIONED:jira-desc-change:2026-12-05',
    ]);
    expect(await getCase(kv, 'th-200', CVE)).toMatchObject({ status: 'open', feedSnapshot: { kev: 'snapshot 2026-12-04', osv: 'live' } });
  });

  it('gives the clocks the story intends: arguable at the SBOM change, after the first mention', async () => {
    const { kv, deps } = await setup();
    await drive(deps);
    const evidence = await listEvidence(kv, CVE, 'th-200');
    const r = computeClocks(evidence, { startedAt: '2026-12-08T09:00:00.000Z' });
    // earliest internal mention: Confluence v3 on 3 Dec; the SBOM listing starlette on 4 Dec is the latest of the three
    expect(r.firsts.internalMention?.observedAt).toBe('2026-12-03T09:00:00.000Z');
    expect(r.arguable?.at).toBe('2026-12-04T09:00:00.000Z');
    expect(r.decidedBy).toBe('affects');
    expect(ladderStatus(evidence).rung).toBe('EXPLOITED');
  });

  it('keeps evidence for other CVEs (a bare mention, every OSV advisory on the SBOM) but opens no case for them', async () => {
    const { kv, deps } = await setup();
    await drive(deps);
    expect((await listEvidence(kv, 'CVE-2030-0001')).map((e) => e.kind)).toEqual(['MENTIONED']);
    expect((await listEvidence(kv, 'CVE-2024-47081')).map((e) => e.kind)).toEqual(['AFFECTS_PRODUCT']); // a requests advisory
    expect((await listCases(kv)).map((c) => c.cveId)).toEqual([CVE]);
  });

  it('reports progress, feed states and notes for the UI to poll', async () => {
    const { kv, deps } = await setup();
    await drive(deps);
    const p = (await getProgress(kv, 'th-200'))!;
    expect(p).toMatchObject({ status: 'done', phase: 'done', feeds: { kev: 'snapshot 2026-12-04', osv: 'live' }, counts: { issues: 1, pages: 2, cases: 1 }, errors: [] });
    expect(p.notes.join(' ')).toMatch(/KEV: using the snapshot/);
  });

  it('is idempotent: scanning again changes nothing, and a person\'s decision survives', async () => {
    const { kv, deps } = await setup();
    await drive(deps);
    const before = [...kv.data.keys()].filter((k) => k.startsWith('evidence:') || k.startsWith('case:')).sort();
    const target = (await listEvidence(kv, CVE, 'th-200')).find((e) => e.kind === 'AFFECTS_PRODUCT')!;
    await assessEvidence(kv, CVE, target.id, { decision: 'accepted', by: 'Manager', at: '2026-12-09T08:00:00.000Z', reason: 'confirmed' });
    await drive(deps);
    expect([...kv.data.keys()].filter((k) => k.startsWith('evidence:') || k.startsWith('case:')).sort()).toEqual(before);
    expect((await listEvidence(kv, CVE, 'th-200')).find((e) => e.id === target.id)?.assessment?.decision).toBe('accepted');
  });

  it('a second scan fetches no old Confluence versions for facts (cache)', async () => {
    const { kv, deps } = await setup();
    await drive(deps);
    let bodies = 0;
    const counting = confluence();
    const original = counting.getVersionBody;
    counting.getVersionBody = async (id, v) => (bodies++, original(id, v));
    await drive({ ...deps, confluence: counting });
    expect(bodies).toBeLessThan(10); // facts cached; only SBOM page and evidence-building reads remain
    void kv;
  });
});

describe('paging and resuming', () => {
  it('follows Jira page tokens and carries the cursor in the event', async () => {
    const { deps } = await setup({ jira: jira([issue, { ...issue, key: 'FSDEMO-3' }]) });
    const steps = await drive(deps);
    expect(steps.filter((s) => s === 'jira')).toHaveLength(2);
    expect((await getProgress(deps.kv, 'th-200'))!.counts.issues).toBe(2);
  });

  it('one bad issue is recorded and the scan carries on', async () => {
    const broken: JiraClient = { ...jira(), getComments: async () => { throw new Error('Jira comments failed with status 500'); } };
    const { deps } = await setup({ jira: broken });
    await drive(deps);
    const p = (await getProgress(deps.kv, 'th-200'))!;
    expect(p.status).toBe('done');
    expect(p.errors[0]).toMatch(/FSDEMO-2.*500/);
  });

  it('a failing step is retried with a delay, then the scan is marked failed with the reason', async () => {
    const { deps } = await setup({ confluence: confluence({ failBody: true }) });
    let event: ScanEvent | undefined = await beginScan(deps.kv, 'th-200');
    let delays: number[] = [];
    for (let i = 0; i < MAX_ATTEMPTS + 2 && event; i++) {
      const r = await runStep(deps, event);
      delays.push(r.delaySeconds);
      event = r.next[0];
    }
    expect(delays).toEqual([60, 60, 60, 0]);
    const p = (await getProgress(deps.kv, 'th-200'))!;
    expect(p.status).toBe('failed');
    expect(p.errors.join(' ')).toMatch(/failed 4 times.*503/);
  });
});

describe('setup problems', () => {
  it('refuses to start for an unknown product', async () => {
    await expect(beginScan(memoryKv(), 'nope')).rejects.toThrow(/unknown product/);
  });
  it('an event for a removed product ends the scan with a message', async () => {
    const { kv, deps } = await setup();
    await kv.delete('product:th-200');
    const r = await runStep(deps, { type: 'jira', productKey: 'th-200' });
    expect(r.next).toEqual([]);
    expect((await getProgress(kv, 'th-200'))!.status).toBe('failed');
  });
  it('a product without an SBOM page still scans and says so', async () => {
    const { kv, deps } = await setup();
    await saveProduct(kv, { key: 'th-200', name: 'x', jiraProjectKeys: ['FSDEMO'], confluenceSpaceKeys: [], sbom: {} });
    await drive(deps);
    const p = (await getProgress(kv, 'th-200'))!;
    expect(p.status).toBe('done');
    expect(p.notes.join(' ')).toMatch(/No SBOM page/);
  });
});
