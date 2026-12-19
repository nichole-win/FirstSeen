/**
 * The one-click demo (goal G-10.2): an administrator picks a Jira project and a Confluence
 * space, and FirstSeen creates a small, clearly labelled story there and scans it, so a new
 * install shows a REAL case with real sources in under a minute.
 *
 * This is the only place the app writes to Jira or Confluence. It writes only when the button
 * is pressed, as the person pressing it (so their own permissions apply), and only:
 *  - one Confluence page holding a CycloneDX parts list,
 *  - one Jira issue and one comment on it.
 * All of them are labelled "safe to delete". The app never edits or deletes anything.
 *
 * The evidence dates are when Jira and Confluence created these items, so the arguable clock
 * starts "now": nothing is backdated.
 */
import { validateProduct } from '../core/product';
import type { KvStore } from '../store/kv';
import { getProduct, saveProduct } from '../store/store';

export const DEMO_PRODUCT_KEY = 'firstseen-demo';
/** A real, well known entry in the CISA KEV catalogue (React Server Components). */
export const DEMO_CVE = 'CVE-2025-55182';
export const DEMO_CASE_ID = `${DEMO_PRODUCT_KEY}:${DEMO_CVE}`;
/**
 * The invented product's parts (G-14.1). The packages, versions and CVEs are real and public:
 * the first four have flaws listed in CISA KEV (so they become cases), the last two have known
 * flaws that nobody is reported to be attacking (so they correctly get none).
 */
const DEMO_PARTS = [
  { name: 'react-server-dom-webpack', version: '19.0.0', purl: 'pkg:npm/react-server-dom-webpack@19.0.0' },
  { name: 'next', version: '15.2.2', purl: 'pkg:npm/next@15.2.2' },
  { name: 'log4j-core', version: '2.14.1', purl: 'pkg:maven/org.apache.logging.log4j/log4j-core@2.14.1' },
  { name: 'tomcat-embed-core', version: '10.1.34', purl: 'pkg:maven/org.apache.tomcat.embed/tomcat-embed-core@10.1.34' },
  { name: 'express', version: '4.19.2', purl: 'pkg:npm/express@4.19.2' },
  { name: 'lodash', version: '4.17.20', purl: 'pkg:npm/lodash@4.17.20' },
];
const LABEL = 'FirstSeen demo (safe to delete)';

/** One REST call that returns parsed JSON and throws a readable Error on failure. */
export type DemoApi = (method: 'GET' | 'POST', path: string, body?: unknown) => Promise<any>;

export interface DemoDeps {
  kv: KvStore;
  isAdmin(): Promise<boolean>;
  jira: DemoApi;
  confluence: DemoApi;
  startScan(productKey: string): Promise<void>;
}

export interface DemoTargets {
  projects: { key: string; name: string }[];
  spaces: { key: string; name: string }[];
  /** Set when the spaces could not be listed: a plain sentence saying what to do. */
  confluenceProblem?: string;
}

/** A site can have FirstSeen on Jira only (Confluence is optional at install). */
const NO_CONFLUENCE =
  'FirstSeen cannot reach Confluence on this site, and the demo needs it for the parts list. ' +
  'Add Confluence to the site, then open the FirstSeen install link again and tick Confluence.';

export type DemoResult =
  | { ok: true; productKey: string; caseId: string; pageId?: string; issueKey?: string }
  | { ok: false; error: string };

const PROJECT_KEY = /^[A-Z][A-Z0-9_]{1,9}$/;
const SPACE_KEY = /^[A-Za-z][A-Za-z0-9]{1,254}$/;

const sbom = JSON.stringify(
  {
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    version: 1,
    metadata: { component: { type: 'application', name: 'Demo web dashboard', version: '1.0' } },
    components: DEMO_PARTS.map((part) => ({ type: 'library', ...part })),
  },
  null,
  2,
);

const pageStorage =
  `<p>${LABEL}. A parts list (CycloneDX) for an invented product, so FirstSeen has something to check.</p>` +
  `<ac:structured-macro ac:name="code"><ac:plain-text-body><![CDATA[${sbom}]]></ac:plain-text-body></ac:structured-macro>`;

/** One paragraph in Atlassian Document Format (Jira REST v3). */
const adf = (text: string) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });

export function makeDemo(deps: DemoDeps) {
  const requireAdmin = async () => {
    if (!(await deps.isAdmin())) throw new Error('Only a Jira administrator can do this.');
  };

  return {
    /** What the person can choose from: only what they themselves can see. */
    async targets(): Promise<DemoTargets> {
      await requireAdmin();
      const [projects, spaces] = await Promise.all([
        deps.jira('GET', '/rest/api/3/project/search?maxResults=50&orderBy=name'),
        // A Confluence failure must not hide the Jira list: null means "could not ask".
        deps.confluence('GET', '/wiki/api/v2/spaces?limit=100&type=global').catch((error) => {
          console.warn(`demo: could not list Confluence spaces: ${String(error).slice(0, 200)}`);
          return null;
        }),
      ]);
      const pick = (list: any[] = []) => list.map((x) => ({ key: String(x.key), name: String(x.name) }));
      return {
        projects: pick(projects?.values),
        spaces: pick(spaces?.results),
        ...(spaces === null ? { confluenceProblem: NO_CONFLUENCE } : {}),
      };
    },

    async create(input: { projectKey?: unknown; spaceKey?: unknown }): Promise<DemoResult> {
      await requireAdmin();
      // Pressing the button again must not fill the site with copies: just scan again.
      if (await getProduct(deps.kv, DEMO_PRODUCT_KEY)) {
        await deps.startScan(DEMO_PRODUCT_KEY);
        return { ok: true, productKey: DEMO_PRODUCT_KEY, caseId: DEMO_CASE_ID };
      }
      const projectKey = String(input.projectKey ?? '');
      const spaceKey = String(input.spaceKey ?? '');
      if (!PROJECT_KEY.test(projectKey)) return { ok: false, error: 'Choose a Jira project.' };
      if (!SPACE_KEY.test(spaceKey)) return { ok: false, error: 'Choose a Confluence space.' };

      let pageId: string | undefined;
      let issueKey: string | undefined;
      try {
        // Everything that can be checked is checked before the first write.
        const project = await deps.jira('GET', `/rest/api/3/project/${projectKey}`);
        const types: any[] = (project?.issueTypes ?? []).filter((t: any) => !t.subtask);
        // Not every project has "Task". Then take an ordinary work item (hierarchy level 0):
        // Jira may list Epic (level 1) first, and an epic is an odd home for a small check.
        const type = types.find((t) => t.name === 'Task') ?? types.find((t) => t.hierarchyLevel === 0) ?? types[0];
        if (!type) return { ok: false, error: `Project ${projectKey} has no issue type to create.` };
        const space = (await deps.confluence('GET', `/wiki/api/v2/spaces?keys=${spaceKey}`))?.results?.[0];
        if (!space) return { ok: false, error: `Space ${spaceKey} was not found.` };

        const page = await deps.confluence('POST', '/wiki/api/v2/pages', {
          spaceId: space.id,
          status: 'current',
          title: `${LABEL}: parts list`,
          body: { representation: 'storage', value: pageStorage },
        });
        pageId = String(page.id);

        const product = validateProduct({
          key: DEMO_PRODUCT_KEY,
          name: 'Demo web dashboard',
          version: '1.0',
          jiraProjectKeys: projectKey,
          confluenceSpaceKeys: spaceKey,
          sbom: { pageId },
        });
        if (!product.ok) return { ok: false, error: product.errors.join(' ') };

        const issue = await deps.jira('POST', '/rest/api/3/issue', {
          fields: {
            project: { key: projectKey },
            issuetype: { id: type.id },
            summary: `${LABEL}: check our web packages`,
            // Three of the five get a "first mention", so their clocks can run. The other two stay
            // unwritten on purpose: FirstSeen should show that nobody has noticed them yet.
            description: adf(
              `Does ${DEMO_CVE} affect the web dashboard? We ship react-server-dom-webpack 19.0.0. ` +
                'Please also check CVE-2025-29927 for our Next.js front end and CVE-2021-44228 for the logging service.',
            ),
          },
        });
        issueKey = String(issue.key);
        await deps.jira('POST', `/rest/api/3/issue/${issueKey}/comment`, {
          body: adf(`A partner reports that ${DEMO_CVE} is being actively exploited in the wild.`),
        });

        // Saved last, so a half-made demo can simply be tried again.
        await saveProduct(deps.kv, product.product);
        await deps.startScan(DEMO_PRODUCT_KEY);
        return { ok: true, productKey: DEMO_PRODUCT_KEY, caseId: DEMO_CASE_ID, pageId, issueKey };
      } catch (e) {
        const made = [pageId && `page ${pageId} was created`, issueKey && `issue ${issueKey} was created`].filter(Boolean).join(' and ');
        const reason = e instanceof Error ? e.message : String(e);
        return { ok: false, error: made ? `The ${made}, then this failed: ${reason} Delete it before trying again.` : reason };
      }
    },
  };
}
