/** The real storage: Forge Key-Value Storage via `@forge/kvs` (not the old `storage` API). */
import { kvs, WhereConditions } from '@forge/kvs';
import type { KvStore, ListPage } from './kv';

export const forgeKv: KvStore = {
  get: <T>(key: string) => kvs.get<T>(key),
  set: (key, value) => kvs.set(key, value),
  async setIfAbsent(key, value) {
    try {
      await kvs.set(key, value, { keyPolicy: 'FAIL_IF_EXISTS' });
      return true;
    } catch (error) {
      // "It exists" and "storage failed" both throw. Reading the key back tells them apart.
      if ((await kvs.get(key)) !== undefined) return false;
      throw error;
    }
  },
  delete: (key) => kvs.delete(key),
  async list<T>(prefix: string, options: { limit?: number; cursor?: string } = {}): Promise<ListPage<T>> {
    let query = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(options.limit ?? 100);
    if (options.cursor) query = query.cursor(options.cursor);
    const page = await query.getMany<T>();
    return { items: page.results.map((r) => ({ key: r.key, value: r.value })), nextCursor: page.nextCursor };
  },
};
