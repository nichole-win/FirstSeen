import type { FactsCache } from '../adapters/confluence';
import type { KvStore } from './kv';

/** Stores per-version facts under `cache:version:<pageId>:<version>` (a version never changes). */
export function kvFactsCache(kv: KvStore): FactsCache {
  const key = (pageId: string, version: number) => {
    if (!/^\d{1,20}$/.test(pageId)) throw new Error(`invalid page id for a storage key: "${pageId}"`);
    return `cache:version:${pageId}:${version}`;
  };
  return {
    get: async (pageId, version) => kv.get<string[]>(key(pageId, version)),
    set: async (pageId, version, facts) => kv.set(key(pageId, version), facts),
  };
}
