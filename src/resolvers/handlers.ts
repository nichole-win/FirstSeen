/**
 * What the UI can ask for (goals G-2.6 and G-2.5). Plain functions with injected helpers,
 * so they can be tested without Forge; index.ts connects them to the real ones.
 * Changing settings and starting scans need a Jira administrator.
 */
import { validateProduct } from '../core/product';
import type { Product } from '../core/types';
import type { KvStore } from '../store/kv';
import { getProduct, listProducts, saveProduct } from '../store/store';
import { beginScan, getProgress, type ScanEvent, type ScanProgress } from '../scan/scanner';

export interface HandlerDeps {
  kv: KvStore;
  /** Is the person calling a Jira administrator? */
  isAdmin(): Promise<boolean>;
  /** Put the first scan event on the queue; returns the job id. */
  pushScan(event: ScanEvent): Promise<string>;
}

export type Saved = { ok: true; product: Product } | { ok: false; errors: string[] };

export function makeHandlers(deps: HandlerDeps) {
  const requireAdmin = async () => {
    if (!(await deps.isAdmin())) throw new Error('Only a Jira administrator can do this.');
  };
  return {
    getProducts: (): Promise<Product[]> => listProducts(deps.kv),

    async saveProduct(input: unknown): Promise<Saved> {
      await requireAdmin();
      const result = validateProduct(input);
      if (!result.ok) return result;
      await saveProduct(deps.kv, result.product);
      return result;
    },

    /** Start a scan and return at once: the scan runs on the queue. */
    async startScan(productKey: unknown): Promise<{ jobId: string }> {
      await requireAdmin();
      if (typeof productKey !== 'string' || !(await getProduct(deps.kv, productKey))) throw new Error('Unknown product.');
      const first = await beginScan(deps.kv, productKey);
      return { jobId: await deps.pushScan(first) };
    },

    async getScanProgress(productKey: unknown): Promise<ScanProgress | null> {
      if (typeof productKey !== 'string') return null;
      return (await getProgress(deps.kv, productKey)) ?? null;
    },
  };
}
