/**
 * Which of these Jira issues and Confluence pages can the person using the app open?
 * (goal G-3.10). Asked as THAT user (`asUser`), so Jira and Confluence apply their own
 * permission checks (project permissions, issue security, space and page restrictions)
 * and we copy none of those rules.
 *
 * Two kinds of call, each batched so the cost does not grow with the evidence:
 *  - Jira:       POST /rest/api/3/search/jql with `key in (...)`: only issues the user can see
 *                come back. 100 keys per call. Scope read:jira-work (already declared).
 *  - Confluence: GET /wiki/api/v2/pages?id=1,2,3: only pages the user can see come back.
 *                100 ids per call. Scope read:page:confluence (already declared).
 * The two kinds run in parallel. Any failure (network, 4xx, 5xx) leaves that kind EMPTY,
 * which hides every item from it: when in doubt, the viewer sees less, never more.
 */
import { asUser, route } from '@forge/api';
import { sourcesOf, type Viewable } from '../core/visibility';
import type { Evidence } from '../core/types';

const BATCH = 100;
/** Only well-formed keys and ids go into a query (they come from storage, but never trust it). */
const ISSUE_KEY = /^[A-Za-z][A-Za-z0-9_]*-\d+$/;
const PAGE_ID = /^\d{1,19}$/;

const chunks = <T>(list: T[]): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += BATCH) out.push(list.slice(i, i + BATCH));
  return out;
};

async function visibleIssues(keys: string[]): Promise<Set<string>> {
  const seen = new Set<string>();
  const valid = keys.filter((k) => ISSUE_KEY.test(k));
  await Promise.all(
    chunks(valid).map(async (batch) => {
      const res = await asUser().requestJira(route`/rest/api/3/search/jql`, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ jql: `key in (${batch.map((k) => `"${k}"`).join(',')})`, fields: ['summary'], maxResults: BATCH }),
      });
      if (!res.ok) throw new Error(`Jira ${res.status}`);
      const data = (await res.json()) as { issues?: { key: string }[] };
      for (const i of data.issues ?? []) seen.add(i.key);
    }),
  );
  return seen;
}

async function visiblePages(ids: string[]): Promise<Set<string>> {
  const seen = new Set<string>();
  const valid = ids.filter((id) => PAGE_ID.test(id));
  await Promise.all(
    chunks(valid).map(async (batch) => {
      const list = batch.join(',');
      const res = await asUser().requestConfluence(route`/wiki/api/v2/pages?id=${list}&limit=${BATCH}`, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(`Confluence ${res.status}`);
      const data = (await res.json()) as { results?: { id: string }[] };
      for (const p of data.results ?? []) seen.add(String(p.id));
    }),
  );
  return seen;
}

/** Never throws: a failed lookup means "can open nothing of that kind". */
export async function lookupViewable(evidence: Evidence[]): Promise<Viewable> {
  const { issueKeys, pageIds } = sourcesOf(evidence);
  const [issues, pages] = await Promise.all([
    issueKeys.length ? visibleIssues(issueKeys).catch((e) => (console.warn('viewer filter: Jira lookup failed', String(e)), new Set<string>())) : new Set<string>(),
    pageIds.length ? visiblePages(pageIds).catch((e) => (console.warn('viewer filter: Confluence lookup failed', String(e)), new Set<string>())) : new Set<string>(),
  ]);
  return { issueKeys: issues, pageIds: pages };
}
