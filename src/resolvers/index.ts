/**
 * Resolver for the Custom UI (goal G-3.1a). The browser calls these by name through
 * `invoke('getCases')` from `@forge/bridge`. Resolvers must answer within 25 seconds,
 * so they only read data and never scan (SPEC 2.7).
 *
 * Today the answers come from the preview fixture; G-3.1b swaps in Forge Storage.
 */
import Resolver from '@forge/resolver';
import { Queue } from '@forge/events';
import { SCAN_QUEUE_KEY } from '../scan/consumer';
import { forgeKv } from '../store/forgeKv';
import { isJiraAdmin } from './forgeAuth';
import { makeHandlers } from './handlers';
import { previewCase, previewCases } from './preview';

const resolver = new Resolver();

/** The case list. */
resolver.define('getCases', () => previewCases());

/** One case with its clocks, ladder and evidence. Payload: `{ id: string }`. */
resolver.define('getCase', ({ payload }) => {
  const id = typeof payload?.id === 'string' ? payload.id : '';
  return previewCase(id);
});

// Settings and scanning (goals G-2.6, G-2.5). Changing settings and starting a scan need a Jira admin.
const app = makeHandlers({
  kv: forgeKv,
  isAdmin: isJiraAdmin,
  pushScan: async (event) => (await new Queue({ key: SCAN_QUEUE_KEY }).push({ body: event })).jobId,
});
resolver.define('getProducts', () => app.getProducts());
resolver.define('saveProduct', ({ payload }) => app.saveProduct(payload));
resolver.define('startScan', ({ payload }) => app.startScan(payload?.productKey));
resolver.define('getScanProgress', ({ payload }) => app.getScanProgress(payload?.productKey));

// Forge calls this exported name (see `handler: resolvers/index.handler` in manifest.yml).
export const handler = resolver.getDefinitions();
