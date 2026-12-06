/**
 * The real Jira client for the adapter: calls Jira's REST API as the app (`asApp`),
 * which is how background scans run. Needs the `read:jira-work` scope only.
 * A failed call throws with the status code (never the response body, which may hold site data).
 */
import { asApp, route } from '@forge/api';
import type { JiraClient } from './jira';

async function json<T>(res: Awaited<ReturnType<ReturnType<typeof asApp>['requestJira']>>, what: string): Promise<T> {
  if (!res.ok) throw new Error(`Jira ${what} failed with status ${res.status}`);
  return (await res.json()) as T;
}

export const forgeJira: JiraClient = {
  async searchIssues(jql, pageToken) {
    const res = await asApp().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ jql, fields: ['summary', 'description', 'created', 'creator'], maxResults: 50, ...(pageToken ? { nextPageToken: pageToken } : {}) }),
    });
    return json(res, 'search');
  },
  async getIssue(issueKey) {
    // Same fields as the search above, so one issue looks the same however it was fetched.
    const res = await asApp().requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,description,created,creator`, { headers: { Accept: 'application/json' } });
    if (res.status === 404) return undefined; // deleted, or the app cannot see it
    return json(res, 'issue');
  },
  async getComments(issueKey, startAt) {
    const res = await asApp().requestJira(route`/rest/api/3/issue/${issueKey}/comment?startAt=${startAt}&maxResults=100`, { headers: { Accept: 'application/json' } });
    return json(res, 'comments');
  },
  async getChangelog(issueKey, startAt) {
    const res = await asApp().requestJira(route`/rest/api/3/issue/${issueKey}/changelog?startAt=${startAt}&maxResults=100`, { headers: { Accept: 'application/json' } });
    return json(res, 'changelog');
  },
};
