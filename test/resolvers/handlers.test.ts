import { describe, expect, it } from 'vitest';
import { makeHandlers, type HandlerDeps } from '../../src/resolvers/handlers';
import { sourcesOf } from '../../src/core/visibility';
import type { Evidence } from '../../src/core/types';
import type { ScanEvent } from '../../src/scan/scanner';
import { previewDetail } from '../../src/resolvers/preview';
import { memoryKv } from '../../src/store/memoryKv';
import { saveEvidence, upsertCase } from '../../src/store/store';

const form = { key: 'th-200', name: 'Heatwise TH-200', jiraProjectKeys: 'fsdemo', confluenceSpaceKeys: 'FSDEMO', sbom: { pageId: '2' } };

/** A viewer who can open everything (the normal admin case). */
const allVisible = async (evidence: Evidence[]) => {
  const { issueKeys, pageIds } = sourcesOf(evidence);
  return { issueKeys: new Set(issueKeys), pageIds: new Set(pageIds) };
};

function setup(admin = true, viewable: HandlerDeps['viewable'] = allVisible) {
  const kv = memoryKv();
  const pushed: ScanEvent[] = [];
  const h = makeHandlers({ kv, isAdmin: async () => admin, viewable, pushScan: async (e) => (pushed.push(e), 'job-1'), now: () => '2026-12-12T14:00:00.000Z', viewer: { accountId: 'acc-1' } });
  return { kv, pushed, h };
}

const ID = 'th-200:CVE-2026-48710';
/** The demo story as stored data: product, case and evidence. */
async function seeded(admin = true, viewable: HandlerDeps['viewable'] = allVisible) {
  const x = setup(admin, viewable);
  await x.h.saveProduct(form).catch(() => undefined);
  if (!admin) await saveProductDirect(x.kv);
  await upsertCase(x.kv, { cveId: 'CVE-2026-48710', productKey: 'th-200', feedSnapshot: { kev: 'snapshot 2026-12-04', osv: 'live' } });
  for (const e of previewDetail().evidence) await saveEvidence(x.kv, e);
  return x;
}
async function saveProductDirect(kv: ReturnType<typeof memoryKv>) {
  const { saveProduct } = await import('../../src/store/store');
  await saveProduct(kv, { key: 'th-200', name: 'Heatwise TH-200', jiraProjectKeys: ['FSDEMO'], confluenceSpaceKeys: ['FSDEMO'], sbom: { pageId: '2' } });
}

describe('settings and scanning', () => {
  it('an admin saves a product, which is validated and cleaned', async () => {
    const { h } = setup();
    expect(await h.saveProduct(form)).toMatchObject({ ok: true, product: { jiraProjectKeys: ['FSDEMO'] } });
    expect((await h.getProducts()).map((p) => p.key)).toEqual(['th-200']);
  });

  it('returns the problems instead of saving a bad product', async () => {
    const { h } = setup();
    const r = await h.saveProduct({ ...form, key: 'Bad Key' });
    expect(r.ok).toBe(false);
    expect(await h.getProducts()).toEqual([]);
  });

  it('a person who is not an admin can neither save settings nor start a scan', async () => {
    const { h, kv, pushed } = setup(false);
    await expect(h.saveProduct(form)).rejects.toThrow(/administrator/);
    await expect(h.startScan('th-200')).rejects.toThrow(/administrator/);
    expect(kv.data.size).toBe(0);
    expect(pushed).toEqual([]);
  });

  it('startScan resets progress, queues the first step and returns at once', async () => {
    const { h, pushed } = setup();
    await h.saveProduct(form);
    expect(await h.startScan('th-200')).toEqual({ jobId: 'job-1' });
    expect(pushed).toEqual([{ type: 'sbom', productKey: 'th-200' }]);
    expect(await h.getScanProgress('th-200')).toMatchObject({ status: 'running', phase: 'sbom' });
  });

  it('startScan refuses an unknown product or a non-string key', async () => {
    const { h, pushed } = setup();
    await expect(h.startScan('nope')).rejects.toThrow(/Unknown product/);
    await expect(h.startScan({ $ne: 1 })).rejects.toThrow(/Unknown product/);
    expect(pushed).toEqual([]);
    expect(await h.getScanProgress('nope')).toBeNull();
    expect(await h.getScanProgress(42)).toBeNull();
  });
});


describe('reading cases (G-3.1b)', () => {
  it('has an empty answer before anything is set up', async () => {
    const r = await setup().h.getCases();
    expect(r).toMatchObject({ products: [], cases: [], alerts: [], viewer: { isAdmin: true, accountId: 'acc-1' } });
    expect(r.disclaimer).toMatch(/not a legal determination/);
  });

  it('lists a case with its rung but no gap until awareness is started', async () => {
    const { h } = await seeded();
    const { cases } = await h.getCases();
    expect(cases).toEqual([expect.objectContaining({ id: ID, productName: 'Heatwise TH-200', rung: 'EXPLOITED', gapMs: undefined })]);
  });

  it('lists which products have alerts on, for "Get started" (G-22.1)', async () => {
    const { h, kv } = await seeded();
    expect((await h.getCases()).alerts).toEqual([]);
    await kv.set('alerts:th-200', { projectKey: 'TH' });
    expect((await h.getCases()).alerts).toEqual([{ productKey: 'th-200', projectKey: 'TH' }]);
  });

  it('returns null for an unknown or malformed case id', async () => {
    const { h } = await seeded();
    expect((await h.getCase('th-200:CVE-2030-0001')).detail).toBeNull();
    expect((await h.getCase('../x')).detail).toBeNull();
    expect((await h.getCase(undefined)).detail).toBeNull();
  });
});

describe('writing decisions and dates', () => {
  it('"start awareness" records the time once and the gap appears at once', async () => {
    const { h } = await seeded();
    const first = (await h.startAwareness(ID)).detail!;
    expect(first.startedAt).toBe('2026-12-12T14:00:00.000Z');
    expect(first.gapMs).toBe(76 * 3_600_000); // arguable 9 Dec 10:00 -> started 12 Dec 14:00
    const again = (await h.startAwareness(ID)).detail!;
    expect(again.startedAt).toBe(first.startedAt);
  });

  it('undoing the start brings the clock back and keeps a record of the undo', async () => {
    const { h, kv } = await seeded();
    const started = (await h.startAwareness(ID)).detail!;
    const undone = (await h.undoAwareness(ID)).detail!;
    expect(undone.startedAt).toBeUndefined();
    expect(undone.gapMs).toBeUndefined();
    expect(undone.case.undoneStarts).toEqual([{ startedAt: started.startedAt, at: '2026-12-12T14:00:00.000Z', by: 'acc-1' }]);
    // nothing to undo: no second record; then it can be started again
    expect((await h.undoAwareness(ID)).detail!.case.undoneStarts).toHaveLength(1);
    expect((await h.startAwareness(ID)).detail!.startedAt).toBe(started.startedAt);
    expect(((await kv.get(`case:th-200:CVE-2026-48710`)) as { undoneStarts: unknown[] }).undoneStarts).toHaveLength(1);
  });

  it('lets only an administrator undo the start', async () => {
    const { h } = await seeded(false);
    await expect(h.undoAwareness(ID)).rejects.toThrow(/administrator/);
  });

  it('rejecting evidence recomputes the clocks and ladder in the same answer', async () => {
    const { h } = await seeded();
    await h.startAwareness(ID);
    const d = (await h.getCase(ID)).detail!;
    const affects = d.evidence.find((e) => e.kind === 'AFFECTS_PRODUCT')!;
    const after = (await h.assess({ id: ID, evidenceId: affects.id, decision: 'rejected', reason: 'wrong component' })).detail!;
    expect(after.clocks.arguable).toBeUndefined();
    expect(after.clocks.missing).toContain('affects');
    expect(after.ladder.reached).not.toContain('AFFECTS_PRODUCT');
    expect(after.evidence.find((e) => e.id === affects.id)?.assessment).toEqual({ decision: 'rejected', by: 'acc-1', at: '2026-12-12T14:00:00.000Z', reason: 'wrong component' });
    // undo
    const undone = (await h.assess({ id: ID, evidenceId: affects.id, decision: 'clear' })).detail!;
    expect(undone.clocks.arguable?.at).toBe('2026-12-09T10:00:00.000Z');
  });

  it('accepting both an affects and an exploited item reaches the ASSESSED rung; the reason is optional', async () => {
    const { h } = await seeded();
    const d = (await h.getCase(ID)).detail!;
    for (const kind of ['AFFECTS_PRODUCT', 'EXPLOITED'] as const) {
      await h.assess({ id: ID, evidenceId: d.evidence.find((e) => e.kind === kind)!.id, decision: 'accepted' });
    }
    expect((await h.getCase(ID)).detail!.ladder.assessed).toBe(true);
  });

  it('refuses a bad decision, a missing item and an unknown case', async () => {
    const { h } = await seeded();
    await expect(h.assess({ id: ID, evidenceId: 'x', decision: 'maybe' })).rejects.toThrow(/Decision must be/);
    await expect(h.assess({ id: ID, evidenceId: 'nope', decision: 'accepted' })).rejects.toThrow(/no evidence/);
    await expect(h.assess({ id: 'th-200:CVE-2030-0001', evidenceId: 'x', decision: 'accepted' })).rejects.toThrow(/Unknown case/);
    await expect(h.assess({ id: ID, decision: 'accepted' })).rejects.toThrow(/Missing evidence id/);
  });

  it('sets, changes and clears the corrective-measure date, giving the 14 day deadline', async () => {
    const { h } = await seeded();
    await h.startAwareness(ID);
    const set = (await h.setCorrectiveDate({ id: ID, date: '2026-12-20' })).detail!;
    expect(set.clocks.started?.deadlines.final14).toBe('2027-01-03T00:00:00.000Z');
    expect((await h.getCase(ID)).detail!.case.correctiveAvailableAt).toBe('2026-12-20T00:00:00.000Z');
    expect((await h.setCorrectiveDate({ id: ID, date: null })).detail!.clocks.started?.deadlines.final14).toBeUndefined();
    await expect(h.setCorrectiveDate({ id: ID, date: '2026-02-31' })).rejects.toThrow(/real date/);
    await expect(h.setCorrectiveDate({ id: ID, date: 'soon' })).rejects.toThrow(/real date/);
  });

  it('marks a stage as submitted with who and when, and undoes it', async () => {
    const { h, kv } = await seeded();
    const d = (await h.setSubmitted({ id: ID, stage: 'ew24', submitted: true })).detail!;
    expect(d.submissions).toEqual({ ew24: { at: '2026-12-12T14:00:00.000Z', by: 'acc-1' } });
    expect((await h.getCases()).cases[0]!.submissions?.ew24?.by).toBe('acc-1');
    await h.setSubmitted({ id: ID, stage: 'notif72', submitted: true });
    const undone = (await h.setSubmitted({ id: ID, stage: 'ew24', submitted: false })).detail!;
    expect(Object.keys(undone.submissions!)).toEqual(['notif72']);
    const empty = (await h.setSubmitted({ id: ID, stage: 'notif72', submitted: false })).detail!;
    expect(empty.submissions).toBeUndefined();
    expect(kv.data.get('case:th-200:CVE-2026-48710')).not.toHaveProperty('submissions');
    await expect(h.setSubmitted({ id: ID, stage: 'soon', submitted: true })).rejects.toThrow(/stage/);
    await expect(h.setSubmitted({ id: ID, stage: 'ew24', submitted: 'yes' })).rejects.toThrow(/true or false/);
  });

  it('a rescan keeps the submissions', async () => {
    const { h, kv } = await seeded();
    await h.setSubmitted({ id: ID, stage: 'ew24', submitted: true });
    await upsertCase(kv, { cveId: 'CVE-2026-48710', productKey: 'th-200', feedSnapshot: { kev: 'live', osv: 'live' } });
    expect((await h.getCase(ID)).detail!.submissions?.ew24).toBeDefined();
  });

  it('every write needs an administrator and changes nothing otherwise', async () => {
    const { h, kv } = await seeded(false);
    const before = JSON.stringify([...kv.data.entries()]);
    await expect(h.startAwareness(ID)).rejects.toThrow(/administrator/);
    await expect(h.assess({ id: ID, evidenceId: 'x', decision: 'accepted' })).rejects.toThrow(/administrator/);
    await expect(h.setCorrectiveDate({ id: ID, date: '2026-12-20' })).rejects.toThrow(/administrator/);
    await expect(h.setSubmitted({ id: ID, stage: 'ew24', submitted: true })).rejects.toThrow(/administrator/);
    expect(JSON.stringify([...kv.data.entries()])).toBe(before);
    expect((await h.getCases()).viewer.isAdmin).toBe(false); // reading still works
  });
});

describe('the packet', () => {
  it('builds the 16 fields from stored data, with absolute links only for an atlassian.net site', async () => {
    const { h } = await seeded();
    await h.startAwareness(ID);
    const p = (await h.getPacket({ id: ID, siteUrl: 'https://one-atlas-ilft.atlassian.net' }))!;
    expect(p.fields).toHaveLength(16);
    expect(p.fields.find((f) => f.id === 'awareness')!.value).toContain('Started: 2026-12-12 14:00 UTC');
    expect(p.appendix).toContain('https://one-atlas-ilft.atlassian.net/wiki/spaces/FSDEMO/pages/2');
    expect(p.appendix).toMatch(/KEV: snapshot 2026-12-04/);
    const evil = (await h.getPacket({ id: ID, siteUrl: 'https://evil.example.com' }))!;
    expect(evil.appendix).not.toContain('evil.example.com');
    expect(await h.getPacket({ id: 'th-200:CVE-2030-0001' })).toBeNull();
  });
});


describe('viewer permission filter (G-3.10)', () => {
  const canOpenNothing = async () => ({ issueKeys: new Set<string>(), pageIds: new Set<string>() });

  it('an admin who can open every source gets the full evidence', async () => {
    const { h } = await seeded();
    const d = (await h.getCase(ID)).detail!;
    expect(d.evidence.some((e) => e.restricted)).toBe(false);
    expect(d.evidence.some((e) => e.excerpt)).toBe(true);
  });

  it('hides the text and link of sources the viewer cannot open, but keeps the case, times and clocks', async () => {
    const full = (await (await seeded()).h.getCase(ID)).detail!;
    const { h } = await seeded(true, canOpenNothing);
    const d = (await h.getCase(ID)).detail!;
    const hidden = d.evidence.filter((e) => e.restricted);
    expect(hidden.length).toBeGreaterThan(0);
    for (const e of hidden) expect(e).toMatchObject({ ref: { url: '' } });
    expect(JSON.stringify(d)).not.toContain('starlette'); // no source text anywhere in the response
    expect(d.evidence.map((e) => [e.kind, e.observedAt])).toEqual(full.evidence.map((e) => [e.kind, e.observedAt]));
    expect(d.clocks.arguable?.at).toBe(full.clocks.arguable?.at);
    expect(d.gapMs).toBe(full.gapMs);
  });

  it('the packet appendix of a restricted viewer carries no source text', async () => {
    const { h } = await seeded(true, canOpenNothing);
    const p = (await h.getPacket({ id: ID }))!;
    expect(p.appendix).toContain('Restricted source');
    expect(p.appendix).not.toContain('starlette');
  });

  it('a viewer cannot accept or reject an item they cannot open', async () => {
    const { h } = await seeded(true, canOpenNothing);
    const target = (await h.getCase(ID)).detail!.evidence.find((e) => e.restricted)!;
    await expect(h.assess({ id: ID, evidenceId: target.id, decision: 'accepted' })).rejects.toThrow(/cannot open/);
  });

  it('no restricted issue key, page id or real evidence id appears anywhere in the case payload, packet or panels', async () => {
    const full = (await (await seeded()).h.getCase(ID)).detail!;
    const { h } = await seeded(true, canOpenNothing);
    const sources = full.evidence.filter((e) => e.ref.issueKey || e.ref.pageId);
    expect(sources.length).toBeGreaterThan(0);
    const d = (await h.getCase(ID)).detail!;
    const text = JSON.stringify([d, await h.getPacket({ id: ID })]);
    for (const e of sources) {
      expect(text).not.toContain(e.id);
      if (e.ref.issueKey) expect(text).not.toContain(e.ref.issueKey);
      if (e.ref.pageId) expect(text).not.toContain(`pageId=${e.ref.pageId}`);
    }
    expect(text).not.toContain('"pageId"');
    expect(text).not.toContain('"issueKey"');
    // Clock references use the same opaque ids as the list, and the clocks are unchanged.
    const ids = new Set(d.evidence.map((e) => e.id));
    for (const e of Object.values(d.clocks.firsts)) expect(ids.has(e!.id)).toBe(true);
    expect(d.clocks.arguable?.at).toBe(full.clocks.arguable?.at);
    // A restricted item is still excluded-from-view only: its decision stays readable.
    expect(d.unreviewed).toBe(full.unreviewed);
  });

  it('a viewer who guesses the REAL id of a restricted item still cannot assess it', async () => {
    const full = (await (await seeded()).h.getCase(ID)).detail!;
    const { h } = await seeded(true, canOpenNothing);
    const real = full.evidence.find((e) => e.ref.issueKey || e.ref.pageId)!;
    await expect(h.assess({ id: ID, evidenceId: real.id, decision: 'rejected' })).rejects.toThrow(/cannot open/);
  });

  it('writes return the viewer-filtered case too', async () => {
    const { h } = await seeded(true, canOpenNothing);
    const r = await h.startAwareness(ID);
    expect(r.detail!.evidence.some((e) => e.restricted)).toBe(true);
    expect(r.detail!.startedAt).toBeDefined();
  });
});

describe('archive and restore (G-7.8a)', () => {
  it('an admin archives a case, it stays in the list flagged, and a rescan write keeps it archived', async () => {
    const { h, kv } = await seeded();
    const r = await h.setArchived({ id: ID, archived: true });
    expect(r.detail?.archived).toBe(true);
    // The scanner updates the feed state with upsertCase: that must not undo the archive.
    await upsertCase(kv, { cveId: 'CVE-2026-48710', productKey: 'th-200', feedSnapshot: { kev: 'live', osv: 'live' } });
    expect((await h.getCases()).cases.find((c) => c.id === ID)?.archived).toBe(true);
    expect((await h.setArchived({ id: ID, archived: false })).detail?.archived).toBe(false);
  });
  it('is admin only, validates the flag, and changes no evidence', async () => {
    const { h } = await seeded(false);
    await expect(h.setArchived({ id: ID, archived: true })).rejects.toThrow(/administrator/);
    const a = await seeded();
    await expect(a.h.setArchived({ id: ID, archived: 'yes' })).rejects.toThrow(/true or false/);
    const before = (await a.h.getCase(ID)).detail?.evidence.length;
    await a.h.setArchived({ id: ID, archived: true });
    expect((await a.h.getCase(ID)).detail?.evidence.length).toBe(before);
  });
});

describe('list summary (G-7.4b)', () => {
  it('carries both clocks and counts affects/exploited evidence nobody has reviewed', async () => {
    const { h } = await seeded();
    const row = (await h.getCases()).cases.find((c) => c.id === ID)!;
    expect(row.arguable?.deadlines.ew24).toBeTruthy();
    expect(row.unreviewed).toBeGreaterThan(0);
    const detail = (await h.getCase(ID)).detail!;
    const first = detail.evidence.find((e) => e.kind === 'EXPLOITED')!;
    await h.assess({ id: ID, evidenceId: first.id, decision: 'accepted' });
    expect((await h.getCases()).cases.find((c) => c.id === ID)!.unreviewed).toBe(row.unreviewed - 1);
  });
});

describe('the Jira issue panel', () => {
  const withIssueCves = async (cves: string[], viewable?: HandlerDeps['viewable']) => {
    const x = await seeded(true, viewable);
    const h = makeHandlers({ kv: x.kv, isAdmin: async () => true, viewable: viewable ?? allVisible, pushScan: async () => 'j', now: () => '2026-12-12T14:00:00.000Z', issueCves: async () => cves });
    return { ...x, h };
  };
  it('finds a tracked case through the CVE named in the issue text', async () => {
    const { h } = await withIssueCves(['CVE-2026-48710']);
    const r = await h.getIssuePanel('FSDEMO-99');
    expect(r.cases.map((c) => c.id)).toEqual([ID]);
    expect(r.cases[0]).toMatchObject({ cveId: 'CVE-2026-48710', productName: 'Heatwise TH-200' });
    expect(r.cases[0]!.arguable).toBeDefined();
  });
  it('finds a case through stored evidence that points at the issue, even if the text read failed', async () => {
    const { h, kv } = await withIssueCves([]);
    await saveEvidence(kv, { ...previewDetail().evidence[0]!, id: 'x1', source: 'jira-issue', ref: { url: '/browse/FSDEMO-7', issueKey: 'FSDEMO-7' } });
    expect((await h.getIssuePanel('FSDEMO-7')).cases).toHaveLength(1);
  });
  it('is empty for an issue that cites nothing tracked, and for a malformed key', async () => {
    const { h } = await withIssueCves(['CVE-2020-0001']);
    expect((await h.getIssuePanel('FSDEMO-1')).cases).toEqual([]);
    expect((await h.getIssuePanel('not a key')).cases).toEqual([]);
    expect((await h.getIssuePanel(undefined)).cases).toEqual([]);
  });
  it('leaves out archived cases and applies the viewer filter', async () => {
    const none = async () => ({ issueKeys: new Set<string>(), pageIds: new Set<string>() });
    const { h, kv } = await withIssueCves(['CVE-2026-48710'], none);
    const r = await h.getIssuePanel('FSDEMO-99');
    expect(r.cases).toHaveLength(1); // the clocks stay; the sources are hidden (see visibility tests)
    await upsertCase(kv, { cveId: 'CVE-2026-48710', productKey: 'th-200', archived: true });
    expect((await h.getIssuePanel('FSDEMO-99')).cases).toEqual([]);
  });
});

describe('the Confluence byline item', () => {
  const withPageCves = async (cves: string[], viewable?: HandlerDeps['viewable']) => {
    const x = await seeded(true, viewable);
    const h = makeHandlers({ kv: x.kv, isAdmin: async () => true, viewable: viewable ?? allVisible, pushScan: async () => 'j', now: () => '2026-12-12T14:00:00.000Z', pageCves: async () => cves });
    return { ...x, h };
  };
  it('finds a case through the CVE named in the page text', async () => {
    const { h } = await withPageCves(['cve-2026-48710']);
    const r = await h.getPagePanel('12345');
    expect(r.cases.map((c) => c.id)).toEqual([ID]);
    expect(r.cases[0]!.arguable).toBeDefined();
  });
  it('finds a case through stored evidence that points at the page (the SBOM page)', async () => {
    const { h } = await withPageCves([]);
    const pageId = previewDetail().evidence.find((e) => e.ref.pageId)!.ref.pageId!;
    expect((await h.getPagePanel(pageId)).cases).toHaveLength(1);
  });
  it('is empty for a page that cites nothing tracked, a malformed id, and archived cases', async () => {
    const { h, kv } = await withPageCves(['CVE-2020-0001']);
    expect((await h.getPagePanel('999')).cases).toEqual([]);
    expect((await h.getPagePanel('1; DROP')).cases).toEqual([]);
    expect((await h.getPagePanel(undefined)).cases).toEqual([]);
    const named = makeHandlers({ kv, isAdmin: async () => true, viewable: allVisible, pushScan: async () => 'j', now: () => '2026-12-12T14:00:00.000Z', pageCves: async () => ['CVE-2026-48710'] });
    await upsertCase(kv, { cveId: 'CVE-2026-48710', productKey: 'th-200', archived: true });
    expect((await named.getPagePanel('999')).cases).toEqual([]);
  });
  it('applies the viewer filter: the clocks stay, hidden sources reveal nothing', async () => {
    const none = async () => ({ issueKeys: new Set<string>(), pageIds: new Set<string>() });
    const { h } = await withPageCves(['CVE-2026-48710'], none);
    const r = await h.getPagePanel('12345');
    expect(r.cases).toHaveLength(1);
    expect(JSON.stringify(r)).not.toMatch(/excerpt|FSDEMO-\d/);
  });
});

describe('Jira issue and alerts (G-18.1)', () => {
  const jira = async (_m: string, path: string) =>
    path.includes('mypermissions') ? { permissions: { CREATE_ISSUES: { havePermission: true } } } : path.includes('/project/') ? { issueTypes: [{ id: '1', name: 'Task' }] } : { key: 'FSDEMO-9' };
  const withJira = (x: Awaited<ReturnType<typeof seeded>>, admin: boolean) =>
    makeHandlers({ kv: x.kv, isAdmin: async () => admin, viewable: allVisible, pushScan: async () => 'j', now: () => '2026-12-12T14:00:00.000Z', jiraAsUser: jira, jiraAsApp: jira });

  it('anyone may create the issue; the case then carries its key', async () => {
    const x = await seeded(false);
    const { detail } = await withJira(x, false).createIssue(ID);
    expect(detail?.alertIssue).toBe('FSDEMO-9');
  });
  it('only an administrator may read or change the alert setting', async () => {
    const x = await seeded();
    await expect(withJira(x, false).setAlerts({ productKey: 'th-200', projectKey: 'FSDEMO' })).rejects.toThrow('administrator');
    await expect(withJira(x, false).getAlerts('th-200')).rejects.toThrow('administrator');
    const h = withJira(x, true);
    expect(await h.setAlerts({ productKey: 'th-200', projectKey: 'FSDEMO' })).toEqual({ alerts: { projectKey: 'FSDEMO' } });
    expect(await h.getAlerts('th-200')).toEqual({ alerts: { projectKey: 'FSDEMO' } });
    await expect(h.setAlerts({ productKey: 'th-200' })).rejects.toThrow('Choose');
  });
});
