import { describe, expect, it } from 'vitest';
import { makeAgentActions, type AgentDeps } from '../../src/agent/actions';
import { sourcesOf } from '../../src/core/visibility';
import { DISCLAIMER } from '../../src/core/packet';
import type { Evidence } from '../../src/core/types';
import { previewDetail } from '../../src/resolvers/preview';
import { memoryKv } from '../../src/store/memoryKv';
import { saveEvidence, saveProduct, upsertCase } from '../../src/store/store';

const allVisible = async (evidence: Evidence[]) => {
  const { issueKeys, pageIds } = sourcesOf(evidence);
  return { issueKeys: new Set(issueKeys), pageIds: new Set(pageIds) };
};
const noneVisible = async () => ({ issueKeys: new Set<string>(), pageIds: new Set<string>() });

const NOW = Date.parse('2026-12-12T14:00:00.000Z');
const CVE = 'CVE-2026-48710';

/** The demo story as stored data, with the agent actions on top. */
async function setup(viewable: AgentDeps['viewable'] = allVisible, issueCves?: AgentDeps['issueCves']) {
  const kv = memoryKv();
  await saveProduct(kv, { key: 'th-200', name: 'Heatwise TH-200', jiraProjectKeys: ['FSDEMO'], confluenceSpaceKeys: ['FSDEMO'], sbom: { pageId: '2' } });
  await upsertCase(kv, { cveId: CVE, productKey: 'th-200', feedSnapshot: { kev: 'snapshot 2026-12-04', osv: 'live' } });
  for (const e of previewDetail().evidence) await saveEvidence(kv, e);
  return { kv, a: makeAgentActions({ kv, viewable, issueCves, nowMs: () => NOW }) };
}

describe('list-open-cases', () => {
  it('lists open cases with both clocks, the gap and deadline counts', async () => {
    const { a } = await setup();
    const r = await a.listOpenCases();
    expect(r.openCases).toBe(1);
    expect(r.cases[0]).toMatchObject({ cveId: CVE, product: 'Heatwise TH-200' });
    expect(r.cases[0]!.arguableClock).not.toBeNull();
    expect(r.cases[0]!.arguableDeadlines.map((b) => b.stage)).toEqual(['ew24', 'notif72', 'final14']);
    expect(r.counts.deadlinesPassed + r.counts.deadlinesDueSoon).toBeGreaterThanOrEqual(0);
    expect(r.disclaimer).toBe(DISCLAIMER);
  });
  it('leaves out archived cases', async () => {
    const { a, kv } = await setup();
    await upsertCase(kv, { cveId: CVE, productKey: 'th-200', archived: true });
    expect((await a.listOpenCases()).openCases).toBe(0);
  });
  it('counts passed deadlines from the injected now, and a submitted stage no longer counts', async () => {
    const { a, kv } = await setup();
    const before = (await a.listOpenCases()).counts.deadlinesPassed;
    expect(before).toBeGreaterThan(0); // the arguable clock is days old at NOW
    await upsertCase(kv, { cveId: CVE, productKey: 'th-200', submissions: { ew24: { at: NOW.toString(), by: 'x' } } as never });
    expect((await a.listOpenCases()).counts.deadlinesPassed).toBe(before - 1);
  });
});

describe('get-case-clocks', () => {
  it('words the gap as text once a person has started the clock', async () => {
    const { a, kv } = await setup();
    await upsertCase(kv, { cveId: CVE, productKey: 'th-200', startedAt: '2026-12-12T12:00:00.000Z' });
    expect((await a.getCaseClocks({ cveId: CVE })).cases[0]!.gap).toEqual(expect.any(String));
  });
  it('answers for a CVE id (case-insensitive)', async () => {
    const { a } = await setup();
    const r = await a.getCaseClocks({ cveId: CVE.toLowerCase() });
    expect(r).toMatchObject({ source: 'cveId' });
    expect(r.cases[0]).toMatchObject({ cveId: CVE });
    expect(r.cases[0]!.gap).toBeNull(); // nobody has started the awareness clock yet: no gap is invented
    expect(r.cases[0]!.arguableDeadlines.some((b) => /^(due in|passed) /.test(b.timing ?? ''))).toBe(true);
  });
  it('reads payload.context.jira.issueKey when no CVE is given, and asks the issue as the viewer', async () => {
    const asked: string[] = [];
    const { a } = await setup(allVisible, async (k) => (asked.push(k), [CVE]));
    const r = await a.getCaseClocks({ context: { jira: { issueKey: 'FSDEMO-9' } } });
    expect(asked).toEqual(['FSDEMO-9']);
    expect(r).toMatchObject({ source: 'jiraIssue', issueKey: 'FSDEMO-9' });
    expect(r.cases.map((c) => c.cveId)).toEqual([CVE]);
  });
  it('says so when the issue cites nothing tracked, and when there is neither CVE nor issue', async () => {
    const { a } = await setup(allVisible, async () => ['CVE-2020-0001']);
    expect((await a.getCaseClocks({ context: { jira: { issueKey: 'FSDEMO-9' } } })).cases).toEqual([]);
    expect(await a.getCaseClocks({})).toMatchObject({ source: 'none', cases: [] });
  });
  it('an explicit CVE wins over the ticket, and a malformed issue key or CVE is not used', async () => {
    const { a } = await setup(allVisible, async () => [CVE]);
    expect((await a.getCaseClocks({ context: { jira: { issueKey: 'x; DROP' } } })).source).toBe('none');
    expect((await a.getCaseClocks({ cveId: CVE, context: { jira: { issueKey: 'FSDEMO-9' } } })).source).toBe('cveId');
    await expect(a.getCaseClocks({ cveId: 'nonsense' })).rejects.toThrow(/cveId/);
  });
});

describe('get-cra-packet-readiness', () => {
  it('counts ready fields per stage and names the missing ones', async () => {
    const { a } = await setup();
    const r = await a.getCraPacketReadiness({ cveId: CVE });
    expect(r.cases).toHaveLength(1);
    const stages = r.cases[0]!.stages;
    expect(stages.map((s) => s.stage)).toEqual(['24h early warning', '72h notification', '14-day final report']);
    for (const s of stages) {
      expect(s.total).toBeGreaterThan(0);
      expect(s.ready + s.missingFields.length).toBe(s.total);
    }
    expect(stages.flatMap((s) => s.missingFields).length).toBeGreaterThan(0); // a person must supply some
  });
  it('covers every open case without a CVE, and none for an unknown CVE', async () => {
    const { a } = await setup();
    expect((await a.getCraPacketReadiness({})).cases).toHaveLength(1);
    expect((await a.getCraPacketReadiness({ cveId: 'CVE-2030-1111' })).cases).toEqual([]);
  });
});

describe('check-cve-exposure', () => {
  it('finds a CVE in the SBOM and internal evidence', async () => {
    const { a } = await setup();
    const r = await a.checkCveExposure({ cveId: CVE });
    expect(r.matches).toHaveLength(1);
    expect(r.matches[0]).toMatchObject({ cveId: CVE, inSbom: true });
    expect(r.matches[0]!.evidenceCounts.affectsProduct).toBeGreaterThan(0);
  });
  it('finds a case by package name through the SBOM excerpt', async () => {
    const { a } = await setup();
    const first = (await a.checkCveExposure({ cveId: CVE })).matches[0]!.sbomExcerpts[0]!;
    const purlName = /pkg:[a-z]+\/([^@\s,]+)/i.exec(first)![1]!;
    expect((await a.checkCveExposure({ packageName: purlName })).matches).toHaveLength(1);
    expect((await a.checkCveExposure({ packageName: 'no-such-lib' })).matches).toEqual([]);
  });
  it('rejects odd input and asks for one when empty', async () => {
    const { a } = await setup();
    await expect(a.checkCveExposure({ packageName: 'a b; rm -rf' })).rejects.toThrow(/packageName/);
    expect((await a.checkCveExposure({})).matches).toEqual([]);
  });
});

describe('permission redaction (all four actions)', () => {
  it('a viewer who cannot open the sources gets no excerpts, links or source text anywhere', async () => {
    const { a } = await setup(noneVisible);
    const all = JSON.stringify([
      await a.listOpenCases(),
      await a.getCaseClocks({ cveId: CVE }),
      await a.getCraPacketReadiness({ cveId: CVE }),
      await a.checkCveExposure({ cveId: CVE }),
    ]);
    const secrets = previewDetail().evidence.filter((e) => e.ref.issueKey || e.ref.pageId);
    expect(secrets.length).toBeGreaterThan(0);
    for (const e of secrets) {
      if (e.excerpt) expect(all).not.toContain(e.excerpt);
      if (e.ref.issueKey) expect(all).not.toContain(e.ref.issueKey);
    }
    // Real evidence ids spell out the issue key or page id: none may appear either.
    for (const e of secrets) expect(all).not.toContain(e.id);
    expect(all).not.toContain('"issueKey"');
    expect(all).not.toContain('"pageId"');
    const exp = await a.checkCveExposure({ cveId: CVE });
    expect(exp.matches[0]!.restrictedItems).toBeGreaterThan(0);
    expect(exp.matches[0]!.sbomExcerpts).toEqual([]);
  });
  it('a package-name search cannot see through restricted sources', async () => {
    const open = await setup();
    const name = /pkg:[a-z]+\/([^@\s,]+)/i.exec((await open.a.checkCveExposure({ cveId: CVE })).matches[0]!.sbomExcerpts[0]!)![1]!;
    const { a } = await setup(noneVisible);
    expect((await a.checkCveExposure({ packageName: name })).matches).toEqual([]);
  });
  it('is read-only: the actions never write to storage', async () => {
    const { a, kv } = await setup();
    const before = JSON.stringify([...kv.data.entries()]);
    await a.listOpenCases(); await a.getCaseClocks({ cveId: CVE }); await a.getCraPacketReadiness({}); await a.checkCveExposure({ cveId: CVE });
    expect(JSON.stringify([...kv.data.entries()])).toBe(before);
  });
});
