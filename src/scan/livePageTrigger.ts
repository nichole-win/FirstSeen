/**
 * Forge entry point for the live Confluence trigger (goal G-18.2): page created or updated.
 * Receiving these events needs `read:confluence-content.summary`
 * (https://developer.atlassian.com/platform/forge/events-reference/confluence/).
 */
import { Queue } from '@forge/events';
import { forgeConfluence } from '../adapters/forgeConfluence';
import { forgeFeedHttp, snapshots } from '../adapters/forgeFeeds';
import { forgeKv } from '../store/forgeKv';
import { alertIfDue } from './alerts';
import { SCAN_QUEUE_KEY } from './consumer';
import { alertsAsApp } from './forgeAlerts';
import { handlePageEvent, type PageEvent } from './livePage';
import { queueScan } from './scanner';

export async function handler(event: PageEvent): Promise<void> {
  const r = await handlePageEvent({
    kv: forgeKv,
    confluence: forgeConfluence,
    http: forgeFeedHttp,
    snapshots,
    now: () => Date.now(),
    rescan: (productKey) => queueScan(forgeKv, productKey, (body) => new Queue({ key: SCAN_QUEUE_KEY }).push({ body })),
    onCase: (id, evidence) => alertIfDue(alertsAsApp, id, evidence),
  }, event);
  // Counts only: no page text or CVE ids in logs.
  console.log(`live page: products=${r.products.length} evidence=${r.evidence} cases=${r.cases} rescans=${r.rescans}`);
}
