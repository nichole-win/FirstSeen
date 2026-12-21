/**
 * The small storage interface the app code uses. Keeping it separate from `@forge/kvs`
 * lets tests run against an in-memory copy (memoryKv.ts) and keeps Forge imports in
 * one file (forgeKv.ts).
 */
export interface ListPage<T> {
  items: { key: string; value: T }[];
  /** Present when there may be more; pass it back as `cursor`. */
  nextCursor?: string;
}

export interface KvStore {
  /** Strongly consistent: sees a value as soon as `set` returns. */
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  /** Set only if the key is free. False when it already had a value (somebody else was first). */
  setIfAbsent<T>(key: string, value: T): Promise<boolean>;
  delete(key: string): Promise<void>;
  /**
   * Keys that start with `prefix`. EVENTUALLY consistent: a record written a moment ago
   * may be missing, so code that has just written must return what it wrote.
   */
  list<T>(prefix: string, options?: { limit?: number; cursor?: string }): Promise<ListPage<T>>;
}
