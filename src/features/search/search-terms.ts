import { selectionValues } from "./building-criteria";

/**
 * The Projects and Location tabs' search terms: each search adds a term (shown as its own chip),
 * stored comma-separated in `searchQuery`. The backend returns results matching any of them.
 */

/** The applied terms (`searchQuery`, or the older `q`), in the order they were added. */
export const searchTerms = (params: URLSearchParams) => selectionValues(params, params.has("searchQuery") ? "searchQuery" : "q");

export type AddTermResult = { terms: string[]; status: "added" | "duplicate" | "empty" };

/**
 * Adds a search term. Commas separate terms in the URL, so they can't be part of one; a term
 * already applied (in any letter case) isn't added twice.
 */
export function addSearchTerm(terms: string[], input: string): AddTermResult {
  const term = input.replace(/,/g, " ").replace(/\s+/g, " ").trim();
  if (!term) return { terms, status: "empty" };
  if (terms.some(t => t.toLowerCase() === term.toLowerCase())) return { terms, status: "duplicate" };
  return { terms: [...terms, term], status: "added" };
}
