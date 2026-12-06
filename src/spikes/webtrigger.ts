/**
 * SPIKE ONLY: temporary web trigger entry point (CLAUDE.md rule 10).
 *
 * Forge calls `handler` when someone sends an HTTP request to the URL that
 * `forge webtrigger create` prints. `?spike=<name>` picks what to run:
 *   - (none) / ping : answers { ok: true } (no secret needed)
 *   - osv           : G-0.6, needs the secret
 *   - kev           : G-0.7, needs the secret
 *   - jira-search   : G-0.2, needs the secret; `&project=KEY`
 *   - confluence-search : G-0.3, needs the secret; `&space=KEY`
 *   - confluence-versions : G-0.4, needs the secret; `&page=PAGE_ID`
 *   - confluence-first-version : G-0.5a, needs the secret; `&page=PAGE_ID`
 *   - records       : G-0.5b/G-0.10, lists the storage records the event triggers wrote; `&clear=1` deletes them first
 *                     (the triggers themselves are `onJiraComment` and `onConfluencePage` in triggers.ts)
 *
 * This folder and the webtrigger module are deleted before submission (G-6.1).
 */
import type { WebTriggerRequest, WebTriggerResponse } from '@forge/api';
import { isAuthorised } from './auth';
import { runConfluenceSearchSpike } from './confluenceSearch';
import { runConfluenceFirstVersionSpike } from './confluenceFirstVersion';
import { runConfluenceVersionsSpike } from './confluenceVersions';
import { clearSpikeRecords, listSpikeRecords } from './triggers';
import { runJiraSearchSpike } from './jiraSearch';
import { runKevSpike } from './kev';
import { runOsvSpike } from './osv';

/** Build a JSON response in the format Forge web triggers expect. */
export function jsonResponse(statusCode: number, data: unknown): WebTriggerResponse {
  return {
    statusCode,
    // Forge expects every header value as an array of strings.
    headers: { 'Content-Type': ['application/json'] },
    body: JSON.stringify(data),
  };
}

const SPIKES: Record<string, (request: WebTriggerRequest) => Promise<unknown>> = {
  osv: () => runOsvSpike(),
  kev: () => runKevSpike(),
  records: async (request) => {
    const cleared = request.queryParameters?.clear?.[0] ? await clearSpikeRecords() : 0;
    return { cleared, records: await listSpikeRecords() };
  },
  'confluence-first-version': (request) => runConfluenceFirstVersionSpike(request.queryParameters?.page?.[0] ?? ''),
  'confluence-versions': (request) => runConfluenceVersionsSpike(request.queryParameters?.page?.[0] ?? ''),
  'confluence-search': (request) => runConfluenceSearchSpike(request.queryParameters?.space?.[0] ?? ''),
  'jira-search': (request) => runJiraSearchSpike(request.queryParameters?.project?.[0] ?? ''),
};

export async function handler(request: WebTriggerRequest): Promise<WebTriggerResponse> {
  const name = request.queryParameters?.spike?.[0] ?? 'ping';
  if (name === 'ping') return jsonResponse(200, { ok: true });

  if (!isAuthorised(request, process.env.SPIKE_SECRET)) {
    return jsonResponse(401, { ok: false, error: 'missing or wrong x-spike-secret' });
  }
  const run = SPIKES[name];
  if (!run) return jsonResponse(404, { ok: false, error: `unknown spike: ${name}` });

  try {
    return jsonResponse(200, { ok: true, result: await run(request) });
  } catch (error) {
    console.error(`spike ${name} failed`, error);
    return jsonResponse(500, { ok: false, error: String(error) });
  }
}
