/**
 * `dynamicProperties` function of the Confluence byline item (G-8.2): sets the label text
 * under the page title, for example "FirstSeen: 2 CVEs". Runs as the viewer, with the same
 * permission filter as the popover. If anything fails the label stays "FirstSeen".
 */
import { forRequest } from './index';

interface BylinePayload { extension?: { content?: { id?: unknown } } }
interface BylineContext { principal?: { accountId?: string } }

export async function bylineProps(payload: BylinePayload, context?: BylineContext) {
  try {
    const id = payload?.extension?.content?.id;
    const { cases } = await forRequest({ accountId: context?.principal?.accountId }).getPagePanel(typeof id === 'string' ? id : String(id ?? ''));
    const n = cases.length;
    return { title: n === 0 ? 'FirstSeen' : `FirstSeen: ${n} CVE${n === 1 ? '' : 's'}`, tooltip: n === 0 ? 'No tracked CVE on this page' : 'Tracked CVEs on this page: open for the two clocks' };
  } catch {
    return { title: 'FirstSeen' };
  }
}
