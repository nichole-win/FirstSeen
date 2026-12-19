import { describe, expect, it } from 'vitest';
import { parseCycloneDx } from '../../src/core/sbomMatch';
import { storageToText } from '../../src/core/cve';
import { DEMO_CASE_ID, DEMO_CVE, DEMO_PRODUCT_KEY, makeDemo, type DemoApi } from '../../src/resolvers/demo';
import { memoryKv } from '../../src/store/memoryKv';
import { getProduct } from '../../src/store/store';

const TASK_TYPES = [{ id: '1', name: 'Sub-task', subtask: true }, { id: '2', name: 'Task', subtask: false }];

function setup({ admin = true, failIssue = false, noConfluence = false, issueTypes = TASK_TYPES as object[] } = {}) {
  const calls: { product: 'jira' | 'confluence'; method: string; path: string; body?: any }[] = [];
  const scans: string[] = [];
  const reply = (product: 'jira' | 'confluence'): DemoApi => async (method, path, body) => {
    calls.push({ product, method, path, body });
    if (noConfluence && product === 'confluence') throw new Error('Confluence said 404: {"status":404,"error":"Not Found"}');
    if (path.startsWith('/wiki/api/v2/spaces')) return { results: [{ id: '900', key: 'DOCS', name: 'Docs' }] };
    if (path === '/wiki/api/v2/pages') return { id: '555' };
    if (path.startsWith('/rest/api/3/project/search')) return { values: [{ key: 'ABC', name: 'Alpha' }] };
    if (path.startsWith('/rest/api/3/project/')) return { issueTypes };
    if (path === '/rest/api/3/issue') {
      if (failIssue) throw new Error('Jira 400: Field "Team" is required.');
      return { key: 'ABC-7' };
    }
    return {};
  };
  const kv = memoryKv();
  const demo = makeDemo({ kv, isAdmin: async () => admin, jira: reply('jira'), confluence: reply('confluence'), startScan: async (k) => void scans.push(k) });
  return { kv, demo, calls, scans };
}

describe('one-click demo (G-10.2)', () => {
  it('lists the projects and spaces to choose from', async () => {
    const { demo } = setup();
    expect(await demo.targets()).toEqual({ projects: [{ key: 'ABC', name: 'Alpha' }], spaces: [{ key: 'DOCS', name: 'Docs' }] });
  });

  // Found on a clean Jira-only site (G-10.6): the Confluence 404 emptied both lists.
  it('still lists the Jira projects when Confluence cannot be reached, and says what to do', async () => {
    const { demo } = setup({ noConfluence: true });
    const targets = await demo.targets();
    expect(targets.projects).toEqual([{ key: 'ABC', name: 'Alpha' }]);
    expect(targets.spaces).toEqual([]);
    expect(targets.confluenceProblem).toMatch(/Add Confluence/);
    // Plain words only: no status codes or response bodies.
    expect(targets.confluenceProblem).not.toMatch(/404|\{/);
  });

  it('creates a parts-list page, an issue and a comment, saves the product and scans', async () => {
    const { demo, calls, scans, kv } = setup();
    const result = await demo.create({ projectKey: 'ABC', spaceKey: 'DOCS' });
    expect(result).toEqual({ ok: true, productKey: DEMO_PRODUCT_KEY, caseId: DEMO_CASE_ID, pageId: '555', issueKey: 'ABC-7' });

    const page = calls.find((c) => c.path === '/wiki/api/v2/pages')!;
    expect(page.body.spaceId).toBe('900');
    expect(page.body.title).toContain('safe to delete');
    // The page really is a CycloneDX parts list the scanner can read.
    // G-14.1: several real parts, so a new site gets several real cases, not one scripted path.
    expect(parseCycloneDx(storageToText(page.body.body.value)).components.map((c) => c.purl)).toEqual([
      'pkg:npm/react-server-dom-webpack@19.0.0',
      'pkg:npm/next@15.2.2',
      'pkg:maven/org.apache.logging.log4j/log4j-core@2.14.1',
      'pkg:maven/org.apache.tomcat.embed/tomcat-embed-core@10.1.34',
      'pkg:npm/express@4.19.2',
      'pkg:npm/lodash@4.17.20',
    ]);

    const issue = calls.find((c) => c.path === '/rest/api/3/issue')!;
    expect(issue.body.fields.issuetype).toEqual({ id: '2' });
    expect(issue.body.fields.summary).toContain('safe to delete');
    expect(JSON.stringify(issue.body)).toContain(DEMO_CVE);
    expect(calls.some((c) => c.path === '/rest/api/3/issue/ABC-7/comment' && JSON.stringify(c.body).includes('actively exploited'))).toBe(true);

    // Two more are mentioned by the team (their clocks can run); the others are only in the parts list.
    const written = JSON.stringify(calls.filter((c) => c.path.startsWith('/rest/api/3/issue')).map((c) => c.body));
    expect(written).toContain('CVE-2025-29927');
    expect(written).toContain('CVE-2021-44228');
    expect(written).not.toContain('CVE-2025-24813');

    expect(await getProduct(kv, DEMO_PRODUCT_KEY)).toMatchObject({ jiraProjectKeys: ['ABC'], confluenceSpaceKeys: ['DOCS'], sbom: { pageId: '555' } });
    expect(scans).toEqual([DEMO_PRODUCT_KEY]);
  });

  // Found on a clean Service Management site (G-11.1): no "Task" type, and Epic came first.
  it('creates an ordinary work item, not an epic, when the project has no Task type', async () => {
    const { demo, calls } = setup({
      issueTypes: [{ id: '10', name: 'Epic', subtask: false, hierarchyLevel: 1 }, { id: '11', name: 'Story', subtask: false, hierarchyLevel: 0 }],
    });
    await demo.create({ projectKey: 'ABC', spaceKey: 'DOCS' });
    expect(calls.find((c) => c.path === '/rest/api/3/issue')!.body.fields.issuetype).toEqual({ id: '11' });
  });

  it('does not create anything twice: a second press only scans again', async () => {
    const { demo, calls, scans } = setup();
    await demo.create({ projectKey: 'ABC', spaceKey: 'DOCS' });
    const before = calls.length;
    expect(await demo.create({ projectKey: 'ABC', spaceKey: 'DOCS' })).toEqual({ ok: true, productKey: DEMO_PRODUCT_KEY, caseId: DEMO_CASE_ID });
    expect(calls.length).toBe(before);
    expect(scans).toHaveLength(2);
  });

  it('is for Jira administrators only, and writes nothing for anyone else', async () => {
    const { demo, calls } = setup({ admin: false });
    await expect(demo.targets()).rejects.toThrow(/administrator/);
    await expect(demo.create({ projectKey: 'ABC', spaceKey: 'DOCS' })).rejects.toThrow(/administrator/);
    expect(calls).toEqual([]);
  });

  it('rejects keys that are not keys, before calling anything', async () => {
    const { demo, calls } = setup();
    expect(await demo.create({ projectKey: 'ABC/../x', spaceKey: 'DOCS' })).toMatchObject({ ok: false });
    expect(await demo.create({ projectKey: 'ABC', spaceKey: '' })).toMatchObject({ ok: false });
    expect(calls).toEqual([]);
  });

  it('says what was already created when a later step fails', async () => {
    const { demo, scans } = setup({ failIssue: true });
    const result = await demo.create({ projectKey: 'ABC', spaceKey: 'DOCS' });
    expect(result).toMatchObject({ ok: false });
    expect((result as { error: string }).error).toContain('page 555 was created');
    expect((result as { error: string }).error).toContain('Team');
    expect(scans).toEqual([]);
  });
});
