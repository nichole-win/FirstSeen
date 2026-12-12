/**
 * Reads the text of ONE Jira issue (summary, description, comments) as the person looking at
 * it (`asUser`), so Jira applies its own permission checks (goal G-7.9a). The Issue Panel
 * uses it to spot CVE ids in the issue they are viewing. Scope: read:jira-work (already declared).
 *
 * Never throws: if the call fails the panel simply falls back to stored evidence, and the
 * viewer sees less, never more.
 */
import { asUser, route } from '@forge/api';
import { adfToText, extractIds, type AdfNode } from '../core/cve';

/** Only a well-formed issue key goes into the URL. */
const ISSUE_KEY = /^[A-Za-z][A-Za-z0-9_]*-\d+$/;

interface IssueFields {
  summary?: string;
  description?: AdfNode | null;
  comment?: { comments?: { body?: AdfNode | null }[] };
}

/** The CVE ids named in this issue's summary, description and comments. */
export async function lookupIssueCves(issueKey: string): Promise<string[]> {
  if (!ISSUE_KEY.test(issueKey)) return [];
  try {
    const res = await asUser().requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,description,comment`, { headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(`Jira ${res.status}`);
    const fields = ((await res.json()) as { fields?: IssueFields }).fields ?? {};
    const text = [fields.summary ?? '', adfToText(fields.description), ...(fields.comment?.comments ?? []).map((c) => adfToText(c.body))].join('\n');
    return extractIds(text).filter((m) => m.kind === 'CVE').map((m) => m.id);
  } catch (e) {
    console.warn('issue panel: could not read the issue text', String(e));
    return [];
  }
}
