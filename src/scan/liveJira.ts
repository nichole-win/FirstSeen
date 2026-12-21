/**
 * Forge entry point for the live Jira trigger (goal G-4.1). Forge calls `handler` for an
 * issue created, issue updated or comment added/edited event (see `trigger:` in
 * manifest.yml). All the work is in live.ts; this file only supplies the real Jira client,
 * feed client and storage. Needs no scopes beyond the ones the scan already uses
 * (`read:jira-work`, `storage:app`; KEV is fetched from the declared egress host).
 */
import { forgeFeedHttp, snapshots } from '../adapters/forgeFeeds';
import { forgeJira } from '../adapters/forgeJira';
import { forgeKv } from '../store/forgeKv';
import { alertIfDue } from './alerts';
import { alertsAsApp } from './forgeAlerts';
import { handleJiraEvent, type JiraEvent } from './live';

export async function handler(event: JiraEvent): Promise<void> {
  const result = await handleJiraEvent({ kv: forgeKv, jira: forgeJira, http: forgeFeedHttp, snapshots, onCase: (id, evidence) => alertIfDue(alertsAsApp, id, evidence) }, event);
  // Counts only: no issue text or CVE ids in logs.
  console.log(`live: products=${result.products.length} evidence=${result.evidence} cases=${result.cases}`);
}
