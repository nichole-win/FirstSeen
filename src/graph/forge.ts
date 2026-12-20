/**
 * Forge wiring for the Teamwork Graph connector (goal G-15.1): the handler the administrator's
 * "Connect" button calls, and the publish step that runs after a scan.
 * A failure here is logged and swallowed: it must never fail a scan.
 */
import { asApp, getAppContext, route } from '@forge/api';
import graph, { type types } from '@forge/teamwork-graph';
import { forgeKv } from '../store/forgeKv';
import { forgetConnection, publishCases, rememberConnection } from './publish';

async function caseUrlBuilder(): Promise<(caseId: string) => string> {
  const res = await asApp().requestJira(route`/rest/api/3/serverInfo`, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Jira server info failed with status ${res.status}`);
  const { baseUrl } = (await res.json()) as { baseUrl: string };
  const { appAri, environmentAri } = getAppContext();
  return (caseId) => `${baseUrl}/jira/apps/${appAri.appId}/${environmentAri.environmentId}/case/${encodeURIComponent(caseId)}`;
}

export async function publishToGraph(productKey?: string): Promise<void> {
  try {
    const caseUrl = await caseUrlBuilder();
    const sent = await publishCases(
      {
        kv: forgeKv,
        sequence: Date.now(), // orders versions in the graph; it never dates evidence
        caseUrl,
        send: async (objects, connectionId) => {
          const result = await graph.setObjects({ objects: objects as unknown as types.Object[], connectionId });
          const rejected = result.results?.rejected ?? [];
          if (!result.success || rejected.length > 0) {
            throw new Error(result.error ?? `${rejected.length} rejected: ${rejected[0]?.errors[0]?.message ?? 'no reason given'}`);
          }
        },
      },
      productKey,
    );
    if (sent > 0) console.log(`graph: sent ${sent} case summaries`);
  } catch (error) {
    console.warn(`graph: could not publish: ${String(error).slice(0, 300)}`);
  }
}

interface ConnectionEvent {
  action?: string;
  connectionId?: string;
}

/** The request may arrive wrapped in `body` or bare, so accept both. */
export async function onConnectionChange(request: ConnectionEvent & { body?: ConnectionEvent }) {
  const { action, connectionId } = request.body ?? request;
  if (!connectionId) return { success: false, message: 'No connection id was given.' };
  if (action === 'DELETED') {
    await forgetConnection(forgeKv, connectionId);
    return { success: true };
  }
  await rememberConnection(forgeKv, connectionId);
  await publishToGraph();
  return { success: true };
}
