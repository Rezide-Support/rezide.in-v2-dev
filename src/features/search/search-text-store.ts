import { useSyncExternalStore } from "react";

/**
 * The text being typed in the properties page's search box, outside React state so a key press
 * doesn't re-render the whole page: only the search box reads it (performance audit PERF-72).
 */
export type SearchTextStore = {
  get(): string;
  set(text: string): void;
  subscribe(listener: () => void): () => void;
};

export function createSearchTextStore(): SearchTextStore {
  let current = "";
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set: (text) => {
      if (text === current) return;
      current = text;
      for (const listener of listeners) listener();
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

/** The typed text; the component re-renders when it changes. The box is empty on the server. */
export const useSearchText = (store: SearchTextStore): string => useSyncExternalStore(store.subscribe, store.get, () => "");
