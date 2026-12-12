/**
 * Stored records (SPEC 2.4, goal G-2.1): Evidence, Case and Product.
 *
 * Key layout (prefixes let `list` find a group):
 *   evidence:<cveId>:<evidenceId>   case:<productKey>:<cveId>   product:<productKey>
 * Writes are upserts: the same item scanned twice gives the same key. A rescan never
 * wipes a person's accept/reject decision (`assessment`).
 *
 * `get` is strongly consistent, `list` is eventually consistent (see kv.ts).
 */
import type { Case, Evidence, Product } from '../core/types';
import type { KvStore } from './kv';

/** Characters Forge keys allow (we use a stricter subset so keys stay readable). */
const KEY_PART = /^[a-zA-Z0-9._#-]+$/;
const CVE_ID = /^CVE-\d{4}-\d{4,7}$/;

function part(value: string, what: string): string {
  if (!KEY_PART.test(value) || value.length > 100) throw new Error(`invalid ${what} for a storage key: "${value}"`);
  return value;
}
function cve(cveId: string): string {
  if (!CVE_ID.test(cveId)) throw new Error(`invalid CVE id for a storage key: "${cveId}"`);
  return cveId;
}

export const keys = {
  /** Evidence ids are already sanitised and capped by `evidenceId` (core/ladder.ts). */
  evidence: (cveId: string, id: string) => `evidence:${cve(cveId)}:${id}`,
  evidencePrefix: (cveId: string) => `evidence:${cve(cveId)}:`,
  case: (productKey: string, cveId: string) => `case:${part(productKey, 'product key')}:${cve(cveId)}`,
  casePrefix: (productKey?: string) => (productKey ? `case:${part(productKey, 'product key')}:` : 'case:'),
  product: (productKey: string) => `product:${part(productKey, 'product key')}`,
  productPrefix: 'product:',
};

/** Read every record under a prefix, following cursors. */
async function listAll<T>(kv: KvStore, prefix: string): Promise<T[]> {
  const out: T[] = [];
  let cursor: string | undefined;
  do {
    const page = await kv.list<T>(prefix, { limit: 100, cursor });
    out.push(...page.items.map((i) => i.value));
    cursor = page.nextCursor;
  } while (cursor);
  return out;
}

// --- Evidence ---

/**
 * Insert or update one piece of evidence. If a record with the same id exists, the
 * stored `assessment` is kept unless the new item brings its own.
 * Returns what is now stored.
 */
export async function saveEvidence(kv: KvStore, evidence: Evidence): Promise<Evidence> {
  const key = keys.evidence(evidence.cveId, evidence.id);
  const existing = await kv.get<Evidence>(key);
  const merged: Evidence = existing?.assessment && !evidence.assessment ? { ...evidence, assessment: existing.assessment } : evidence;
  await kv.set(key, merged);
  return merged;
}

/** Evidence for one CVE, optionally only for one product. Sorted by time, then id. */
export async function listEvidence(kv: KvStore, cveId: string, productKey?: string): Promise<Evidence[]> {
  const all = await listAll<Evidence>(kv, keys.evidencePrefix(cveId));
  return all
    .filter((e) => !productKey || e.productKey === productKey)
    .sort((a, b) => a.observedAt.localeCompare(b.observedAt) || a.id.localeCompare(b.id));
}

/** Every stored evidence item, for every CVE (the daily watchdog walks all of it). */
export async function listAllEvidence(kv: KvStore): Promise<Evidence[]> {
  return listAll<Evidence>(kv, 'evidence:');
}

/** Record a person's decision on one item. Throws if the item does not exist. */
export async function assessEvidence(
  kv: KvStore,
  cveId: string,
  evidenceId: string,
  assessment: NonNullable<Evidence['assessment']>,
): Promise<Evidence> {
  const key = keys.evidence(cveId, evidenceId);
  const existing = await kv.get<Evidence>(key);
  if (!existing) throw new Error(`no evidence ${evidenceId} for ${cveId}`);
  const updated = { ...existing, assessment };
  await kv.set(key, updated);
  return updated;
}

/** Remove a person's decision from one item (undo). */
export async function clearAssessment(kv: KvStore, cveId: string, evidenceId: string): Promise<Evidence> {
  const key = keys.evidence(cveId, evidenceId);
  const existing = await kv.get<Evidence>(key);
  if (!existing) throw new Error(`no evidence ${evidenceId} for ${cveId}`);
  const { assessment: _removed, ...rest } = existing;
  await kv.set(key, rest);
  return rest;
}

// --- Case ---

export async function getCase(kv: KvStore, productKey: string, cveId: string): Promise<Case | undefined> {
  return kv.get<Case>(keys.case(productKey, cveId));
}

/**
 * Create a case, or update the fields given. Fields not given are kept, so a rescan
 * that only knows the feed state does not erase `startedAt`.
 */
export async function upsertCase(
  kv: KvStore,
  change: Pick<Case, 'cveId' | 'productKey'> & Partial<Case>,
): Promise<Case> {
  const existing = await getCase(kv, change.productKey, change.cveId);
  const defined = Object.fromEntries(Object.entries(change).filter(([, v]) => v !== undefined));
  const next = { status: 'open', ...existing, ...defined } as Case;
  await kv.set(keys.case(change.productKey, change.cveId), next);
  return next;
}

export async function listCases(kv: KvStore, productKey?: string): Promise<Case[]> {
  return (await listAll<Case>(kv, keys.casePrefix(productKey))).sort(
    (a, b) => a.productKey.localeCompare(b.productKey) || a.cveId.localeCompare(b.cveId),
  );
}

// --- Product ---

export async function saveProduct(kv: KvStore, product: Product): Promise<Product> {
  await kv.set(keys.product(product.key), product);
  return product;
}

export async function getProduct(kv: KvStore, productKey: string): Promise<Product | undefined> {
  return kv.get<Product>(keys.product(productKey));
}

export async function listProducts(kv: KvStore): Promise<Product[]> {
  return (await listAll<Product>(kv, keys.productPrefix)).sort((a, b) => a.key.localeCompare(b.key));
}
