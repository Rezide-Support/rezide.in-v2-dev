import "server-only";
import { api } from "@/lib/api/client";
import { MAX_PAGE_SIZE } from "@/lib/api/page-size";
import { BACKEND_ID_PATTERN } from "@/lib/ids";
import { sharedCache } from "@/lib/shared-cache";
import type { ProjectSearchCriteria, PropertySearchCriteria } from "@/types/models";
import { toProjectFilters, type BackendProjectRow } from "./project-mapper";
import { countPropertyListings } from "./properties";

/*
 * Server only. The search boxes' typeahead lists every project in the city, whatever its status or
 * listings, so a pick could find nothing: a Ready to Move project on the Under Construction tab, or
 * a project with no listings for sale. These check suggested projects against the search a pick
 * runs, so the typeahead can leave those out (src/app/api/search/check).
 */

export type SuggestedProject = { id: string; name: string };

/** Most suggested projects checked at once by the project search (one backend page holds them all). */
export const MAX_PROJECT_CHECKS = MAX_PAGE_SIZE;
/** Most suggested projects checked by the property search (a count each), and how many counts run at once. */
export const MAX_LISTING_CHECKS = 10;
const LISTING_CHECK_CONCURRENCY = 4;

/** Shared by every visitor for a minute, as the searches themselves are. Failures aren't kept. */
const CHECK_TTL_MS = 60_000;
const checks = sharedCache("suggestionChecks.v1", 500);

const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The ids of these suggested projects that a project search with these filters finds (the search
 * box's status tab, and on the search page its other filters). One backend request for them all.
 */
export function projectIdsMatching(c: ProjectSearchCriteria, projects: SuggestedProject[]): Promise<string[]> {
  const wanted = projects.filter((p) => BACKEND_ID_PATTERN.test(p.id) && p.name.trim()).slice(0, MAX_PROJECT_CHECKS);
  if (wanted.length === 0) return Promise.resolve([]);
  const criteria: ProjectSearchCriteria = { ...c, q: "", page: 1, perPage: MAX_PROJECT_CHECKS, sort: "latest" };
  const key = `projects|${JSON.stringify([criteria, wanted.map((p) => p.id)])}`;
  return checks.get(key, CHECK_TTL_MS, async () => {
    const { data } = await api.post<{ data?: BackendProjectRow[] }>("/Inventory/project/filter/new", {
      ...toProjectFilters(criteria),
      // The backend joins these into one regular expression: names are matched as written.
      project_names_localities_subRegions: [...new Set(wanted.map((p) => escapeRegex(p.name.trim())))],
    });
    const found = new Set((data.data ?? []).map((row) => String(row._id ?? "").toLowerCase()));
    return wanted.filter((p) => found.has(p.id.toLowerCase())).map((p) => p.id);
  });
}

/**
 * The ids of these suggested projects that a property search with these filters (Sale / Rent,
 * category, availability...) finds listings for. One count per project, as the result page counts
 * them; a failed count keeps its project.
 */
export async function projectIdsWithListings(c: PropertySearchCriteria, projects: SuggestedProject[]): Promise<string[]> {
  const wanted = projects.filter((p) => p.name.trim()).slice(0, MAX_LISTING_CHECKS);
  const kept: boolean[] = [];
  for (let i = 0; i < wanted.length; i += LISTING_CHECK_CONCURRENCY) {
    const batch = wanted.slice(i, i + LISTING_CHECK_CONCURRENCY).map((p) =>
      countPropertyListings({ ...c, q: p.name.trim(), page: 1, perPage: 9, sort: "latest", view: "list" }).then((n) => n > 0, () => true),
    );
    kept.push(...(await Promise.all(batch)));
  }
  return wanted.filter((_, i) => kept[i]).map((p) => p.id);
}
