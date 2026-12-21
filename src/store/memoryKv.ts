import type { KvStore, ListPage } from './kv';

/** An in-memory KvStore for tests. Lists in key order and pages with a numeric cursor. */
export function memoryKv(): KvStore & { data: Map<string, unknown> } {
  const data = new Map<string, unknown>();
  return {
    data,
    async get<T>(key: string) {
      return data.has(key) ? (structuredClone(data.get(key)) as T) : undefined;
    },
    async set(key, value) {
      data.set(key, structuredClone(value));
    },
    async setIfAbsent(key, value) {
      if (data.has(key)) return false;
      data.set(key, structuredClone(value));
      return true;
    },
    async delete(key) {
      data.delete(key);
    },
    async list<T>(prefix: string, options: { limit?: number; cursor?: string } = {}): Promise<ListPage<T>> {
      const keys = [...data.keys()].filter((k) => k.startsWith(prefix)).sort();
      const from = options.cursor ? Number(options.cursor) : 0;
      const limit = options.limit ?? 100;
      const slice = keys.slice(from, from + limit);
      return {
        items: slice.map((key) => ({ key, value: structuredClone(data.get(key)) as T })),
        nextCursor: from + limit < keys.length ? String(from + limit) : undefined,
      };
    },
  };
}
