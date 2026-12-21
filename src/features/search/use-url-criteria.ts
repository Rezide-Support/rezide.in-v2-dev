"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";

/**
 * Binds criteria to the URL so back/forward and shared links restore the same results.
 * Updates normally add a history entry, but can replace a temporary entry.
 * Changing anything other than the page resets to page 1.
 *
 * The URL changes with the native History API, which Next.js syncs with
 * useSearchParams: the results update at once, with no server round trip
 * (these pages fetch their results in the browser).
 */
export function useUrlCriteria<T extends { page: number }>(
  parse: (params: URLSearchParams) => T,
  serialize: (criteria: T) => URLSearchParams,
) {
  const params = useSearchParams();
  const pathname = usePathname();
  const key = params.toString();
  const criteria = useMemo(() => parse(new URLSearchParams(key)), [key, parse]);

  const update = useCallback(
    (patch: Partial<T>, opts: { scroll?: boolean; replace?: boolean } = {}) => {
      const next = { ...criteria, ...patch } as T;
      if (!("page" in patch)) next.page = 1;
      const qs = serialize(next).toString();
      const url = qs ? `${pathname}?${qs}` : pathname;
      if (opts.replace) window.history.replaceState(null, "", url);
      else window.history.pushState(null, "", url);
      if (opts.scroll) window.scrollTo({ top: 0 });
    },
    [criteria, serialize, pathname],
  );

  return { criteria, update };
}
