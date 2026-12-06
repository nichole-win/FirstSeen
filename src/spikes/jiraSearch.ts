/**
 * SPIKE ONLY (G-0.2, S1a): which Jira search queries find a CVE id that sits in
 * an issue's summary, description or comment?
 *
 * Runs as the app (`asApp`), which is how background scans will run later.
 * Endpoint: POST /rest/api/3/search/jql (the current one; /search is deprecated).
 * Scope: read:jira-work.
 */
import { asApp, route } from '@forge/api';

/** Project keys look like FS or MY_PROJ. Checking it keeps odd text out of the JQL. */
const PROJECT_KEY = /^[A-Z][A-Z0-9_]{1,9}$/;

export const TARGET_ID = 'CVE-2024-3094';
export const LOOKALIKE_ID = 'CVE-2024-30940'; // must NOT be found when searching for TARGET_ID

/** The queries under test. `{p}` is the project clause. */
export function buildQueries(projectKey: string): Record<string, string> {
  if (!PROJECT_KEY.test(projectKey)) throw new Error('invalid project key');
  const p = `project = ${projectKey} AND`;
  return {
    textPhrase: `${p} text ~ "\\"${TARGET_ID}\\""`,
    textPlain: `${p} text ~ "${TARGET_ID}"`,
    summaryPhrase: `${p} summary ~ "\\"${TARGET_ID}\\""`,
    descriptionPhrase: `${p} description ~ "\\"${TARGET_ID}\\""`,
    commentPhrase: `${p} comment ~ "\\"${TARGET_ID}\\""`,
    // Fallback strategy from SPEC section 5: search the loose word, filter locally.
    textCveWord: `${p} text ~ "CVE"`,
    // Discovery probes: can we find ids we do not know in advance?
    textWildcardCve: `${p} text ~ "CVE*"`,
    textWildcardYear: `${p} text ~ "CVE-2024*"`,
    textYearPhrase: `${p} text ~ "\\"CVE-2024\\""`,
    textWildcardLeading: `${p} text ~ "*3094"`,
    // False-positive probe: the look-alike id with one more digit.
    textLookalike: `${p} text ~ "\\"${LOOKALIKE_ID}\\""`,
  };
}

/** Run one JQL query and return the matching issue keys (first page only). */
async function search(jql: string): Promise<{ status: number; keys: string[]; ms: number }> {
  const started = Date.now(); // timing only, never used to date evidence
  const res = await asApp().requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ jql, fields: ['summary'], maxResults: 50 }),
  });
  const ms = Date.now() - started;
  if (!res.ok) return { status: res.status, keys: [], ms };
  const data = (await res.json()) as { issues?: { key: string }[] };
  return { status: res.status, ms, keys: (data.issues ?? []).map((i) => i.key).sort() };
}

export async function runJiraSearchSpike(projectKey: string) {
  const queries = buildQueries(projectKey);
  const results: Record<string, unknown> = {};
  // One after another: simple, and 7 queries stay far below the time limit.
  for (const [name, jql] of Object.entries(queries)) {
    results[name] = { jql, ...(await search(jql)) };
  }
  return results;
}
