/**
 * The Forge side of the one-click demo: REST calls made as the person pressing the button.
 * Scopes: write:jira-work (create the issue and comment), write:page:confluence (create the
 * page), read:space:confluence (list spaces and find a space id).
 */
import { asUser, assumeTrustedRoute } from '@forge/api';
import type { DemoApi } from './demo';

const call = (product: 'Jira' | 'Confluence'): DemoApi => async (method, path, body) => {
  // The paths are built in demo.ts from fixed text and keys checked against strict patterns.
  const target = assumeTrustedRoute(path);
  const init = { method, headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) };
  const res = product === 'Jira' ? await asUser().requestJira(target, init) : await asUser().requestConfluence(target, init);
  if (!res.ok) throw new Error(`${product} said ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
};

export const jiraAsUser = call('Jira');
export const confluenceAsUser = call('Confluence');
