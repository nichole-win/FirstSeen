/** The Forge side of alerts: issues the app opens by itself are created as the app (`write:jira-work`). */
import { asApp, assumeTrustedRoute } from '@forge/api';
import { forgeKv } from '../store/forgeKv';
import type { AlertDeps, JiraApi } from './alerts';

const jiraAsApp: JiraApi = async (method, path, body) => {
  // The paths are built in alerts.ts from fixed text and project keys checked against a strict pattern.
  const res = await asApp().requestJira(assumeTrustedRoute(path), {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) throw new Error(`Jira said ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
};

export const alertsAsApp: AlertDeps = { kv: forgeKv, jira: jiraAsApp, now: () => Date.now() };
