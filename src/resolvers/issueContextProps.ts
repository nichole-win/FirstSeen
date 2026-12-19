/**
 * `dynamicProperties` function of the Jira issue context module (G-8.7): the small label beside
 * "FirstSeen" in the issue's right-hand column, for example "2 CVEs", so nobody has to open
 * anything to know the issue cites a tracked CVE. Runs as the viewer, with the same permission
 * filter as the panel. If there is nothing to say, or anything fails, there is no label.
 */
import { forRequest } from './index';

interface ContextPayload { extension?: { issue?: { key?: unknown } } }
interface ContextCaller { principal?: { accountId?: string } }

export async function issueContextProps(payload: ContextPayload, context?: ContextCaller) {
  try {
    const key = payload?.extension?.issue?.key;
    const { cases } = await forRequest({ accountId: context?.principal?.accountId }).getIssuePanel(key);
    const n = cases.length;
    if (n === 0) return {};
    return { status: { type: 'lozenge', value: { label: `${n} CVE${n === 1 ? '' : 's'}`, type: 'removed' } } };
  } catch {
    return {};
  }
}
