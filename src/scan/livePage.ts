/**
 * Live updates from Confluence (goal G-18.2). A page was created or edited:
 *  - it is a product's parts list: queue a scan, because only a scan asks OSV what the parts mean;
 *  - it is in a space a product watches: re-read that ONE page, as the Jira trigger does for an issue.
 * Without this, a change in Confluence waited for the daily check, which can use up the 24 hours.
 *
 * Evidence times come from the page's own versions, never from the event or the clock.
 * Pure TypeScript: Confluence, feeds, storage and the queue are injected (wiring: livePageTrigger.ts).
 */
import { evidenceFromPage, type ConfluenceClient } from '../adapters/confluence';
import { isStalled } from '../core/scanStalled';
import type { Evidence } from '../core/types';
import { listProducts, saveEvidence } from '../store/store';
import { kvFactsCache } from '../store/versionCache';
import { openCases, type LiveDeps, type LiveResult } from './live';
import { getProgress } from './scanner';

export interface LivePageDeps extends Omit<LiveDeps, 'jira'> {
  confluence: ConfluenceClient;
  /** Queue a scan of one product. */
  rescan(productKey: string): Promise<unknown>;
  now(): number;
}

/** The part of a Confluence page event we use. */
export interface PageEvent {
  content?: { id?: unknown; type?: unknown; title?: unknown; space?: { key?: unknown } };
}

const PAGE_ID = /^\d{1,19}$/;

export async function handlePageEvent(deps: LivePageDeps, event: PageEvent | undefined): Promise<LiveResult & { rescans: number }> {
  const result = { products: [] as string[], evidence: 0, cases: 0, rescans: 0 };
  const id = String(event?.content?.id ?? '');
  const space = String(event?.content?.space?.key ?? '').toLowerCase();
  if (event?.content?.type !== 'page' || !PAGE_ID.test(id)) return result;

  const found = new Map<string, Evidence[]>();
  for (const product of await listProducts(deps.kv)) {
    const isPartsList = product.sbom.pageId === id;
    const watched = space !== '' && product.confluenceSpaceKeys.some((k) => k.toLowerCase() === space);
    if (!isPartsList && !watched) continue;
    result.products.push(product.key);
    if (isPartsList) {
      // A scan that is already going reads the page itself; starting over would lose its progress.
      const p = await getProgress(deps.kv, product.key);
      if (p?.status !== 'running' || isStalled(p, deps.now())) {
        await deps.rescan(product.key);
        result.rescans += 1;
      }
      continue; // the scan covers everything else this page says
    }
    const title = typeof event.content.title === 'string' ? event.content.title : undefined;
    const { evidence } = await evidenceFromPage(deps.confluence, id, product.key, { cache: kvFactsCache(deps.kv), ...(title ? { title } : {}) });
    for (const e of evidence) await saveEvidence(deps.kv, e);
    result.evidence += evidence.length;
    if (evidence.length > 0) found.set(product.key, evidence);
  }
  if (found.size === 0) return result;
  const opened = await openCases(deps, found);
  return { ...result, evidence: result.evidence + opened.written, cases: opened.cases };
}
