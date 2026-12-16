/*
 * The listing search's text holds one or more terms, comma-separated (`searchQuery=Lodha,Oberoi`),
 * the format the Projects and Location tabs use. A listing matches when it matches any term.
 * No imports: the server-side matcher (./match) and the backend request builders use this too.
 */

/** The most terms read from one search, a safety bound well beyond normal use. */
export const MAX_QUERY_TERMS = 100;
/** The longest single term kept. */
const MAX_TERM_LENGTH = 100;

/** The distinct terms of a search text (case-insensitive), in order, without blanks. */
export function queryTerms(q: string | null | undefined): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const raw of (q ?? "").split(",")) {
    const term = raw.replace(/\s+/g, " ").trim().slice(0, MAX_TERM_LENGTH).trim();
    const key = term.toLowerCase();
    if (!term || seen.has(key)) continue;
    seen.add(key);
    terms.push(term);
    if (terms.length === MAX_QUERY_TERMS) break;
  }
  return terms;
}

/** The search text for a list of terms. */
export const joinQueryTerms = (terms: string[]) => terms.join(",");
