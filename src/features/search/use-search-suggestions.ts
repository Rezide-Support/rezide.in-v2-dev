"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { locationQueries } from "@/lib/queries";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import type { SearchSuggestion, SuggestionKind, SuggestionScope } from "@/services/locations";
import { fetchSearchSuggestions, toSuggestion } from "@/services/locations";
import type { ProjectSearchCriteria, PropertySearchCriteria } from "@/types/models";
import { serializeProjectCriteria, serializePropertyCriteria } from "./criteria";

/** Most suggested projects checked per list: the project search (one request for all), the property search (a count each). */
const MAX_PROJECT_CHECKS = { projects: 100, properties: 10 } as const;

/**
 * The search a suggestion box runs, so its suggested projects can be checked against it:
 * the project search with its status tab (and filters), or the property search with Sale / Rent,
 * category and filters. Suggestions list every project in the city, whatever its status or listings.
 */
export type SuggestionCheck =
  | { for: "projects"; criteria: ProjectSearchCriteria }
  | { for: "properties"; criteria: PropertySearchCriteria };

/** The search's filters as a query string, without what the check sets itself (text, paging, sort, view). */
const checkParams = (check: SuggestionCheck) =>
  check.for === "projects"
    ? serializeProjectCriteria({ ...check.criteria, q: "", page: 1, perPage: 9, sort: "latest" })
    : serializePropertyCriteria({ ...check.criteria, q: "", page: 1, perPage: 9, sort: "latest", view: "list" });

/** Most suggestions shown under a search box. */
const MAX_SUGGESTIONS = 8;

/**
 * Suggestions through this site's /api/search proxy. Shared by the typeahead and by code that
 * needs the same list on submit (the Location view's area lookup), so both read one cache entry.
 */
export const proxySuggestionsQuery = (query: string, city: string, scope: SuggestionScope) => ({
  queryKey: ["locations", "proxy-suggestions", query, city, scope] as const,
  staleTime: 5 * 60_000,
  queryFn: async ({ signal }: { signal: AbortSignal }): Promise<SearchSuggestion[]> => {
    const response = await fetch(`/api/search?${new URLSearchParams({ q: query, city, scope })}`, { signal });
    if (!response.ok) throw new Error("Couldn't load search suggestions.");
    const json: { result: Parameters<typeof toSuggestion>[0][] } = await response.json();
    return json.result.map(toSuggestion);
  },
});

/**
 * Typeahead suggestions for a search box, as rezide.in's search bars show them:
 * waits for a pause in typing, skips an empty box, and keeps only the kinds the
 * box can search (e.g. no realtors in a property search). `scope: "developer"` is
 * the backend's list that also has builders, as rezide.in's project search uses.
 */
export function useSearchSuggestions(
  input: string,
  { city, kinds, scope = "all", limit = MAX_SUGGESTIONS, proxy = false, check }: {
    city: string;
    kinds: readonly SuggestionKind[];
    scope?: SuggestionScope;
    proxy?: boolean;
    /** How many to show (rezide.in's project search shows them all, in a scrolling list). */
    limit?: number;
    /** Leave out suggested projects this search would find nothing for (see SuggestionCheck). */
    check?: SuggestionCheck;
  },
) {
  const query = useDebouncedValue(input.trim(), 300);
  const defaults = locationQueries.suggestions(query, city, scope);
  const proxied = proxySuggestionsQuery(query, city, scope);
  const { data, isFetching, isError, refetch } = useQuery<SearchSuggestion[]>({
    queryKey: proxy ? proxied.queryKey : defaults.queryKey,
    staleTime: 5 * 60_000,
    queryFn: proxy ? proxied.queryFn : () => fetchSearchSuggestions(query, { city, scope }),
    enabled: query !== "",
    // Keep the last list on screen while the next one loads, so it doesn't flicker per keystroke.
    placeholderData: keepPreviousData,
  });
  const candidates = query === "" ? [] : (data ?? []).filter((s) => kinds.includes(s.kind));
  const toCheck = check ? candidates.filter((s) => s.kind === "project" && s.id).slice(0, MAX_PROJECT_CHECKS[check.for]) : [];
  const filters = check ? checkParams(check).toString() : "";
  const checked = useQuery({
    queryKey: ["locations", "suggestion-check", check?.for, filters, toCheck.map((s) => s.id)] as const,
    staleTime: 60_000,
    enabled: toCheck.length > 0,
    // Keep the last answer while the next list is checked, so projects in both don't flicker.
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }): Promise<string[]> => {
      const params = new URLSearchParams(filters);
      params.set("for", check!.for);
      toCheck.forEach((s) => {
        params.append("s_id", s.id);
        params.append("s_name", s.name);
      });
      const response = await fetch(`/api/search/check?${params}`, { signal });
      if (!response.ok) throw new Error("Couldn't check the suggestions.");
      return ((await response.json()) as { ids: string[] }).ids;
    },
  });
  const found = new Set(checked.data ?? []);
  // A project is shown once its search is known to find it. If the check fails, nothing is hidden.
  const shown = (s: SearchSuggestion) => !check || s.kind !== "project" || !s.id || checked.isError || found.has(s.id);
  const suggestions: SearchSuggestion[] = candidates.filter(shown).slice(0, limit);
  return { suggestions, isFetching: isFetching || checked.isFetching, isError, refetch };
}
