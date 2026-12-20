// Opening the Jira issue of a case: once, in time, and without flooding (G-18.1).
import { describe, expect, it } from 'vitest';
import type { Evidence } from '../../src/core/types';
import { sampleCases } from '../../src/resolvers/sample';
import { loadDetail } from '../../src/resolvers/cases';
import { alertAfterScan, alertIfDue, openIssueByHand, setAlerts, type AlertDeps } from '../../src/scan/alerts';
import { progressKey } from '../../src/scan/scanner';
import { memoryKv } from '../../src/store/memoryKv';
import { saveEvidence, saveProduct, upsertCase } from '../../src/store/store';

const [, RUNNING, UNNOTICED] = sampleCases();
const NOW = Date.parse('2026-12-15T09:00:00.000Z');

async function setup({ allowed = true, noDueDate = false, fail = false } = {}) {
  const kv = memoryKv();
  const made: any[] = [];
  const state = { fail, now: NOW };
  const deps: AlertDeps = {
    kv,
    now: () => state.now,
    jira: async (method, path, body: any) => {
      if (path.startsWith('/rest/api/3/mypermissions')) return { permissions: { CREATE_ISSUES: { havePermission: allowed } } };
      if (path.startsWith('/rest/api/3/project/')) return { issueTypes: [{ id: '9', name: 'Epic', hierarchyLevel: 1 }, { id: '2', name: 'Story', hierarchyLevel: 0 }] };
      if (method === 'POST' && path === '/rest/api/3/issue') {
        if (state.fail) throw new Error('Jira said 400: Field "Team" is required.');
        if (noDueDate && body.fields.duedate) throw new Error('Jira said 400: {"errors":{"duedate":"Field \'duedate\' cannot be set."}}');
        made.push(body.fields);
        return { key: `SEC-${made.length}` };
      }
      throw new Error(`unexpected ${method} ${path}`);
    },
  };
  await saveProduct(kv, { key: 'sample', name: 'Gateway', jiraProjectKeys: ['SEC'], confluenceSpaceKeys: [], sbom: {} });
  const add = async (d: typeof RUNNING) => {
    await upsertCase(kv, { cveId: d!.cveId, productKey: 'sample' });
    for (const e of d!.evidence) await saveEvidence(kv, e);
  };
  return { kv, deps, made, add, state };
}

describe('automatic issues', () => {
  it('does nothing until an administrator turned alerts on', async () => {
    const { deps, made, add } = await setup();
    await add(RUNNING);
    expect(await alertIfDue(deps, RUNNING!.id)).toBeUndefined();
    expect(made).toEqual([]);
  });

  it('opens one issue with the deadline, in an ordinary work item type, and remembers it', async () => {
    const { kv, deps, made, add } = await setup();
    await setAlerts(deps, 'sample', 'SEC');
    await add(RUNNING);
    expect(await alertIfDue(deps, RUNNING!.id)).toBe('SEC-1');
    expect(made[0]).toMatchObject({ project: { key: 'SEC' }, issuetype: { id: '2' }, duedate: RUNNING!.clocks.arguable!.deadlines.ew24.slice(0, 10) });
    expect((await loadDetail(kv, RUNNING!.id))).toMatchObject({ alertIssue: 'SEC-1', alertsOn: true });
  });

  it('opens only one when several events arrive together, or later', async () => {
    const { deps, made, add } = await setup();
    await setAlerts(deps, 'sample', 'SEC');
    await add(RUNNING);
    await Promise.all([1, 2, 3].map(() => alertIfDue(deps, RUNNING!.id)));
    await alertIfDue(deps, RUNNING!.id);
    expect(made).toHaveLength(1);
  });

  it('does not flood: cases already on the list when alerts are turned on get no issue', async () => {
    const { deps, made, add } = await setup();
    await add(RUNNING);
    await add(UNNOTICED);
    await setAlerts(deps, 'sample', 'SEC');
    await alertIfDue(deps, RUNNING!.id);
    await alertIfDue(deps, UNNOTICED!.id);
    expect(made).toEqual([]);
  });

  it('still tells when the 24 hours of such a case start later', async () => {
    const { deps, made, add } = await setup();
    await add(UNNOTICED);
    await setAlerts(deps, 'sample', 'SEC');
    const note: Evidence = { ...UNNOTICED!.evidence[0]!, id: 'note', kind: 'MENTIONED', source: 'jira-comment', observedAt: '2026-12-17T08:00:00.000Z', precision: 'instant' };
    // Not stored yet as far as listing knows: passed along by the trigger.
    expect(await alertIfDue(deps, UNNOTICED!.id, [note])).toBe('SEC-1');
    expect(made[0].summary).toMatch(/^Early warning due/);
  });

  it('opens an issue for an attacked flaw nobody has written about', async () => {
    const { deps, made, add } = await setup();
    await setAlerts(deps, 'sample', 'SEC');
    await add(UNNOTICED);
    await alertIfDue(deps, UNNOTICED!.id);
    expect(made[0].summary).toMatch(/^Check today/);
  });

  it('stays quiet for archived cases and after a person started the clock', async () => {
    const { kv, deps, made, add } = await setup();
    await setAlerts(deps, 'sample', 'SEC');
    await add(RUNNING);
    await upsertCase(kv, { cveId: RUNNING!.cveId, productKey: 'sample', archived: true });
    await alertIfDue(deps, RUNNING!.id);
    await upsertCase(kv, { cveId: RUNNING!.cveId, productKey: 'sample', archived: false, startedAt: '2026-12-15T10:00:00.000Z' });
    await alertIfDue(deps, RUNNING!.id);
    expect(made).toEqual([]);
  });

  it('creates the issue without a due date when the project has no such field', async () => {
    const { deps, made, add } = await setup({ noDueDate: true });
    await setAlerts(deps, 'sample', 'SEC');
    await add(RUNNING);
    expect(await alertIfDue(deps, RUNNING!.id)).toBe('SEC-1');
    expect(made[0].duedate).toBeUndefined();
  });

  it('never throws; it keeps the reason, and the next event tries again', async () => {
    const { kv, deps, made, add, state } = await setup({ fail: true });
    await setAlerts(deps, 'sample', 'SEC');
    await add(RUNNING);
    expect(await alertIfDue(deps, RUNNING!.id)).toBeUndefined();
    expect(await kv.get('alerts:sample')).toMatchObject({ projectKey: 'SEC', lastError: expect.stringContaining('Team') });
    state.fail = false;
    expect(await alertIfDue(deps, RUNNING!.id)).toBe('SEC-1');
    expect(await kv.get('alerts:sample')).toEqual({ projectKey: 'SEC' });
    expect(made).toHaveLength(1);
  });

  it('retries a claim that was lost when a run died', async () => {
    const { kv, deps, made, add, state } = await setup();
    await setAlerts(deps, 'sample', 'SEC');
    await add(RUNNING);
    await kv.set(`alert:sample:${RUNNING!.cveId}`, { at: NOW, kind: 'clock' });
    await alertIfDue(deps, RUNNING!.id);
    expect(made).toHaveLength(0);
    state.now = NOW + 11 * 60_000;
    await alertIfDue(deps, RUNNING!.id);
    expect(made).toHaveLength(1);
  });

  it('checks every case of a finished scan', async () => {
    const { kv, deps, made, add } = await setup();
    await setAlerts(deps, 'sample', 'SEC');
    await add(RUNNING);
    await add(UNNOTICED);
    await kv.set(progressKey('sample'), { status: 'done', exploitedCves: [RUNNING!.cveId, UNNOTICED!.cveId] });
    await alertAfterScan(deps, 'sample');
    expect(made).toHaveLength(2);
  });
});

describe('turning alerts on', () => {
  it('needs a watched project in which the app may create issues', async () => {
    await expect(setAlerts((await setup()).deps, 'sample', 'OTHER')).rejects.toThrow('one of the Jira projects');
    await expect(setAlerts((await setup({ allowed: false })).deps, 'sample', 'SEC')).rejects.toThrow('may not create issues');
  });
  it('can be turned off', async () => {
    const { deps, made, add } = await setup();
    await setAlerts(deps, 'sample', 'SEC');
    expect(await setAlerts(deps, 'sample', null)).toBeNull();
    await add(RUNNING);
    await alertIfDue(deps, RUNNING!.id);
    expect(made).toEqual([]);
  });
});

describe('the button', () => {
  it('works with alerts off, also for a case that was already known, and only once', async () => {
    const { deps, made, add } = await setup();
    await add(RUNNING);
    await setAlerts(deps, 'sample', 'SEC');
    expect(await openIssueByHand(deps, RUNNING!.id)).toBe('SEC-1');
    expect(await openIssueByHand(deps, RUNNING!.id)).toBe('SEC-1');
    expect(made).toHaveLength(1);
  });
  it('passes Jira’s reason on and can be pressed again', async () => {
    const { deps, add, state } = await setup({ fail: true });
    await add(RUNNING);
    await expect(openIssueByHand(deps, RUNNING!.id)).rejects.toThrow('Team');
    state.fail = false;
    expect(await openIssueByHand(deps, RUNNING!.id)).toBe('SEC-1');
  });
  it('refuses an unknown case', async () => {
    await expect(openIssueByHand((await setup()).deps, 'x')).rejects.toThrow('Unknown case');
  });
});
