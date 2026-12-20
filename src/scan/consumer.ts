/**
 * Queue consumer for the backfill scan (goal G-2.5). Forge calls `handler` once per queued
 * event (async events API v2: the data is on `event.body`, not `event.payload`).
 * It runs one step (see scanner.ts) and pushes the next one. Runs up to 900 seconds
 * (`timeoutSeconds` in manifest.yml).
 */
import { Queue } from '@forge/events';
import { forgeConfluence } from '../adapters/forgeConfluence';
import { forgeFeedHttp, snapshots } from '../adapters/forgeFeeds';
import { forgeJira } from '../adapters/forgeJira';
import { publishToGraph } from '../graph/forge';
import { alertAfterScan } from './alerts';
import { alertsAsApp } from './forgeAlerts';
import { forgeKv } from '../store/forgeKv';
import { runStep, type ScanEvent } from './scanner';

/** The queue key must match `queue:` of the consumer module in manifest.yml. */
export const SCAN_QUEUE_KEY = 'firstseen-scan';

const TYPES = ['sbom', 'jira', 'confluence', 'finish'];

/** The event came from our own code, but a queue is an input: check its shape anyway. */
function isScanEvent(body: unknown): body is ScanEvent {
  const b = body as Partial<ScanEvent> | null;
  return typeof b?.productKey === 'string' && typeof b?.type === 'string' && TYPES.includes(b.type);
}

export async function handler(event: { body?: unknown }): Promise<void> {
  if (!isScanEvent(event.body)) {
    console.error('scan: ignoring an event with an unexpected body');
    return; // returning normally means "delivered": a malformed event is never retried
  }
  const { next, delaySeconds } = await runStep(
    { kv: forgeKv, jira: forgeJira, confluence: forgeConfluence, http: forgeFeedHttp, snapshots },
    event.body,
  );
  // A finished scan may have completed the evidence of a case: open its issue if alerts are on.
  if (event.body.type === 'finish' && next.length === 0) await alertAfterScan(alertsAsApp, event.body.productKey);
  // It also refreshes the case summaries in Teamwork Graph, if an admin connected it.
  if (event.body.type === 'finish' && next.length === 0) await publishToGraph(event.body.productKey);
  if (next.length > 0) {
    // One push may hold up to 50 events; a scan only ever has one next step.
    await new Queue({ key: SCAN_QUEUE_KEY }).push(next.map((body) => ({ body, ...(delaySeconds > 0 ? { delayInSeconds: delaySeconds } : {}) })));
  }
}
