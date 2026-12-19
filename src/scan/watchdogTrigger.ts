/**
 * Forge entry point for the daily watchdog (goal G-8.3). Forge calls `handler` once a day
 * (`scheduledTrigger` with `interval: day` in manifest.yml). All the logic is in watchdog.ts.
 * No new scopes: it reads the KEV feed (declared egress), uses storage and the scan queue.
 */
import { Queue } from '@forge/events';
import { forgeFeedHttp, snapshots } from '../adapters/forgeFeeds';
import { forgeKv } from '../store/forgeKv';
import { queueScan } from './scanner';
import { SCAN_QUEUE_KEY } from './consumer';
import { runWatchdog } from './watchdog';

export async function handler(): Promise<void> {
  const r = await runWatchdog({
    kv: forgeKv,
    http: forgeFeedHttp,
    snapshots,
    rescan: async (productKey) => {
      await queueScan(forgeKv, productKey, (body) => new Queue({ key: SCAN_QUEUE_KEY }).push({ body }));
    },
  });
  // Counts only: no issue text, no CVE ids in logs.
  console.log(`watchdog: kev=${r.kev} checked=${r.checked} newlyListed=${r.newlyListed.length} opened=${r.casesOpened} refreshed=${r.casesRefreshed} rescans=${r.rescans}`);
}
