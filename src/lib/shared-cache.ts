/*
 * A small server-side cache shared by every request (and every route bundle) in this process:
 * a value is loaded once, reused until its time is up, and requests that arrive while it loads
 * share that one load. Only successful loads are kept: a failure is forgotten at once, so the
 * next request tries again. Entries beyond `maxEntries` are dropped, least recently used first.
 */

type Entry = { value: Promise<unknown>; doneAt?: number; ttlMs: number };

export type SharedCache = {
  /** The cached value for `key`, or the result of `load` (kept for `ttlMs` if it succeeds). */
  get<T>(key: string, ttlMs: number, load: () => Promise<T>, now?: number): Promise<T>;
  /** Forgets everything (tests). */
  clear(): void;
};

export function sharedCache(name: string, maxEntries: number): SharedCache {
  const key = Symbol.for(`rezide.sharedCache.${name}`);
  const store = globalThis as unknown as Record<symbol, Map<string, Entry> | undefined>;
  const map = (store[key] ??= new Map<string, Entry>());

  return {
    get<T>(entryKey: string, ttlMs: number, load: () => Promise<T>, now = Date.now()): Promise<T> {
      const hit = map.get(entryKey);
      if (hit && (hit.doneAt === undefined || now - hit.doneAt < hit.ttlMs)) {
        // Least recently used order: a read moves the entry to the end.
        map.delete(entryKey);
        map.set(entryKey, hit);
        return hit.value as Promise<T>;
      }
      const value = load();
      const entry: Entry = { value, ttlMs };
      map.delete(entryKey);
      map.set(entryKey, entry);
      while (map.size > maxEntries) map.delete(map.keys().next().value as string);
      value.then(
        () => {
          entry.doneAt = Date.now();
        },
        () => {
          if (map.get(entryKey) === entry) map.delete(entryKey);
        },
      );
      return value;
    },
    clear: () => map.clear(),
  };
}
