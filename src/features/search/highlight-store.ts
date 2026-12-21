import { useSyncExternalStore } from "react";

/**
 * The hovered result on the properties page (a card, or a pin on the map), outside React state so a
 * hover doesn't re-render the whole page: only the components reading it do (performance audit PERF-11).
 */
export type HighlightStore = {
  get(): string | null;
  /** Stable: safe to pass to memoised cards. */
  set(id: string | null): void;
  subscribe(listener: () => void): () => void;
};

export function createHighlightStore(): HighlightStore {
  let current: string | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set: (id) => {
      if (id === current) return;
      current = id;
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** What `select` picks from the highlighted id; the component re-renders only when that changes. */
export function useHighlight<T>(store: HighlightStore, select: (id: string | null) => T): T {
  const read = () => select(store.get());
  // Nothing is highlighted on the server, as with the useState(null) this replaces.
  return useSyncExternalStore(store.subscribe, read, () => select(null));
}
