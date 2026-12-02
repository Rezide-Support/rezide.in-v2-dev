"use client";

import { useEffect, useRef, useState } from "react";

/** `value`, once it has stopped changing for `delayMs` (typeahead requests wait for a pause in typing). */
export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);
  return debounced;
}

/**
 * `value`, passed on at once when it changes after a quiet spell of `delayMs`; while changes keep
 * coming faster than that, passed on once they pause. A single click isn't kept waiting, and a
 * quick run of clicks still costs only its first and last request.
 */
export function useLeadingDebounce<T>(value: T, delayMs = 150): T {
  const [settled, setSettled] = useState(value);
  const lastChange = useRef(0);
  useEffect(() => {
    const now = Date.now();
    const quiet = now - lastChange.current >= delayMs;
    lastChange.current = now;
    const t = setTimeout(() => setSettled(value), quiet ? 0 : delayMs);
    return () => clearTimeout(t);
  }, [value, delayMs]);
  return settled;
}
