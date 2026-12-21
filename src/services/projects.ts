import { setBounded } from "@/lib/bounded-cache";
import { MAX_PAGE_SIZE } from "@/lib/api/page-size";
import { sharedCache } from "@/lib/shared-cache";
import { cache as cacheDetail } from "react";
import { BACKEND_ID_PATTERN } from "@/lib/ids";
import { ApiError, api } from "@/lib/api/client";
import { paginate } from "@/features/search/match";
import { defaultPropertyCriteria } from "@/features/search/criteria";
import { AVAILABLE_LISTING_STATUS_ID } from "@/features/search/sale-filter-options";
import { countPropertyListings } from "./properties";
import type { Intent, Paginated, Project, ProjectSearchCriteria, Property } from "@/types/models";
import type { DeveloperStats, ProjectDetail } from "./catalog";
import { fetchLandmarks, findLocality } from "./localities";
import { isProjectCityIndexReady, projectCityLookup, withSearchCity } from "./project-city-index";
import { inChosenBudgets, projectMediaOf, toConfigurationPlans, toListingProject, toProject, toProjectFilters, withProjectDetail, type BackendProjectDetail, type BackendProjectRow } from "./project-mapper";
import { toProperty, type BackendListingPage } from "./property-mapper";
import { queryTerms } from "@/features/search/query-terms";
import {
  serviceCountProjects,
  serviceProjectDetail,
  serviceProjectPage,
  serviceProjectsByIds,
  serviceSearchProjects,
  toProjectRow,
  frontendService,
  toServiceProject,
  toServiceProperty,
  usesFrontendService,
  type ServiceListingCard,
  type ServiceProjectCard,
} from "./frontend-service";

/*
 * Server only: projects from the Rezide backend, the same endpoints as rezide.in's
 * /api/projects routes. Detail records hold the developer's bank and PAN details, so
 * the browser only ever gets what ./project-mapper.ts copies. Contract: docs/API.md.
 */

const FILTER_URL = "/Inventory/project/filter/new";
type ProjectPage = { data?: BackendProjectRow[]; result_count?: number };
type Filters = ReturnType<typeof toProjectFilters>;

const postFilters = (body: Filters, timeout?: number) => api.post<ProjectPage>(FILTER_URL, body, timeout ? { timeout } : undefined).then((r) => r.data);

/* ---------------- Search ---------------- */

/** Rows per backend request: the shared cap (src/lib/api/page-size.ts). */
const PAGE_SIZE = MAX_PAGE_SIZE;
const MAX_PROJECTS = 6000;
const TTL_MS = 5 * 60_000;
/** A big page is slow, and many at once overload the backend, so they go a few at a time. */
const PAGE_TIMEOUT_MS = 60_000;
const PAGE_CONCURRENCY = 3;
/**
 * Full downloads (up to 24 pages each) running at once in this process. Others wait for a slot,
 * so many year or multi-budget searches can't download thousands of projects together (FE-15).
 */
const MAX_FULL_DOWNLOADS = 2;

type SearchState = {
  cache: Map<string, { at: number; projects: Promise<Project[]> }>;
  active: number;
  waiting: (() => void)[];
};
/** On globalThis so every route bundle in the process shares one cache and one limit (FE-6, FE-15). */
const SEARCH_KEY = Symbol.for("rezide.projectSearch.v1");
const searchStore = globalThis as typeof globalThis & { [SEARCH_KEY]?: SearchState };
const searchState: SearchState = (searchStore[SEARCH_KEY] ??= { cache: new Map(), active: 0, waiting: [] });
const cache = searchState.cache;

/** Runs a full download once a slot is free; a finished one hands its slot to the next waiting. */
async function withDownloadSlot<T>(work: () => Promise<T>): Promise<T> {
  if (searchState.active >= MAX_FULL_DOWNLOADS) await new Promise<void>((resolve) => searchState.waiting.push(resolve));
  else searchState.active++;
  try {
    return await work();
  } finally {
    const next = searchState.waiting.shift();
    if (next) next();
    else searchState.active--;
  }
}

/** Empties the cache (tests). */
export const resetProjectCache = () => {
  cache.clear();
  projectSearches.clear();
  detailCache.clear();
  listingExtras.clear();
  pickerSearches.clear();
  countPools.clear();
  cardExtrasCache.clear();
};

/**
 * A listing page's extras (its project card, project counts, similar units, broker and combined
 * units), shared by every visitor for a few minutes (incident review FE-18). The listing itself is
 * never cached: the backend counts a view each time it is read.
 */
export const LISTING_EXTRAS_TTL_MS = 5 * 60_000;
export const listingExtras = sharedCache("listingExtras.v1", 1000);

/** The Compare pickers' searches, shared by every visitor for a few minutes (incident review FE-19). */
export const PICKER_SEARCH_TTL_MS = 5 * 60_000;
export const pickerSearches = sharedCache("compareSearches.v1", 500);

/** Only New Launch can't be read from a row (the backend words them as Under Construction). */
const statusFor = (c: ProjectSearchCriteria) => (c.status.length === 1 && c.status[0] === "nl" ? "nl" : undefined);

/** Everything matching the filters, for the checks the backend can't do. Fetched in pages and kept for a few minutes. */
function allMatching(c: ProjectSearchCriteria, now = Date.now()): Promise<Project[]> {
  const body = { ...toProjectFilters(c), page: 1, pageSize: PAGE_SIZE };
  const key = JSON.stringify(body);
  const hit = cache.get(key);
  if (hit && now - hit.at < TTL_MS) return hit.projects;
  const load = async () => {
    const [first, cityOf] = await Promise.all([postFilters(body, PAGE_TIMEOUT_MS), projectCityLookup()]);
    const pageCount = Math.ceil(Math.min(first.result_count ?? 0, MAX_PROJECTS) / PAGE_SIZE);
    const pages = [first];
    for (let next = 2; next <= pageCount; next += PAGE_CONCURRENCY) {
      const batch = Array.from({ length: Math.min(PAGE_CONCURRENCY, pageCount - next + 1) }, (_, i) => postFilters({ ...body, page: next + i }, PAGE_TIMEOUT_MS));
      pages.push(...(await Promise.all(batch)));
    }
    // The search is filtered by city, so a project the city index doesn't know yet is in c.city.
    const urlCity = withSearchCity(cityOf, c.city);
    return pages.flatMap((p) => (p.data ?? []).map((row) => toProject(row, c.city, statusFor(c), urlCity)));
  };
  // Identical searches share this one download (the cache holds the promise while it runs).
  const projects = withDownloadSlot(load);
  setBounded(cache, key, { at: now, projects }, 25, TTL_MS, now);
  projects.catch(() => { if (cache.get(key)?.projects === projects) cache.delete(key); });
  return projects;
}

/**
 * The project search. Most filters are the backend's. It ignores possession years and
 * treats budgets as one range, so those searches are checked here.
 */
export function searchProjects(c: ProjectSearchCriteria): Promise<Paginated<Project>> {
  // Shared by every visitor for a minute, as the browser already treats it (see projectSearches).
  return projectSearches.get(`search|${JSON.stringify(c)}`, PROJECT_SEARCH_TTL_MS, () => loadProjectSearch(c));
}

/**
 * Project searches and counts, shared by every visitor for a minute: the server sends no session to
 * the backend, so an answer is the same for everyone. Failures aren't kept. Results are shared:
 * callers must not change them.
 */
const PROJECT_SEARCH_TTL_MS = 60_000;
const projectSearches = sharedCache("projectSearches.v1", 500);

/**
 * Whether a project search or count goes to the frontend service. It takes a single search term
 * (`q` must be one string), so a search with several terms goes to the Rezide backend, which
 * matches any of them (project_names_localities_subRegions).
 */
const projectsViaService = (c: ProjectSearchCriteria) => usesFrontendService("projects") && queryTerms(c.q).length <= 1;

async function loadProjectSearch(c: ProjectSearchCriteria): Promise<Paginated<Project>> {
  // The frontend service filters possession years and budget tiers itself, and its cards carry
  // the Details table: one request, no full download, no second request per page.
  if (projectsViaService(c)) return serviceSearchProjects(c, withSearchCity(await projectCityLookup(), c.city));
  // projectPeriod is a backend filter (toProjectFilters sends it) and no local check reads it, so it
  // no longer forces the full download: every Projects-home card click used to fetch every matching
  // project in pages to show 9 (API inspection J-07). Same filters, order and total.
  if (c.years.length === 0 && c.possessionAfter === undefined && c.budget.length <= 1) {
    const [page, cityOf] = await Promise.all([postFilters(toProjectFilters(c)), projectCityLookup()]);
    const total = page.result_count ?? 0;
    return {
      // The search is filtered by city, so a project the city index doesn't know yet is in c.city.
      // Backend rows: always load their Details tables (the service may be on for single-term searches).
      items: await withConfigurations((page.data ?? []).map((row) => toProject(row, c.city, statusFor(c), withSearchCity(cityOf, c.city))), false),
      total,
      page: c.page,
      perPage: c.perPage,
      pageCount: Math.max(1, Math.ceil(total / c.perPage)),
    };
  }
  const all = await allMatching(c);
  const page = paginate(all.filter((p) => passesLocalChecks(p, c)), c.page, c.perPage);
  return { ...page, items: await withConfigurations(page.items, false) };
}

/** The checks the backend can't do: possession years and separate budget tiers. */
const passesLocalChecks = (p: Pick<Project, "priceFrom" | "priceTo" | "possessionYear">, c: ProjectSearchCriteria) =>
  (c.years.length === 0 || (p.possessionYear !== undefined && c.years.includes(p.possessionYear))) &&
  (c.possessionAfter === undefined || (p.possessionYear !== undefined && p.possessionYear > c.possessionAfter)) &&
  (c.budget.length <= 1 || inChosenBudgets(p, c));

/**
 * How many projects the search would find: the filter dialogs' "Apply (N projects)" (FE-20).
 * The same number as searchProjects' total, without what only the result cards need (their price
 * tables cost the backend a tower scan per project, and the city index for their links).
 */
export function countProjects(c: ProjectSearchCriteria): Promise<number> {
  return projectSearches.get(`count|${JSON.stringify(c)}`, PROJECT_SEARCH_TTL_MS, () => loadProjectCount(c));
}

/** The backend's count for a filter body: only `result_count`, no rows (as rezide.in's /api/projects/count). */
const COUNT_URL = `${FILTER_URL}/count`;

async function loadProjectCount(c: ProjectSearchCriteria): Promise<number> {
  if (projectsViaService(c)) return serviceCountProjects(c);
  if (c.years.length === 0 && c.budget.length <= 1) {
    const { data } = await api.post<{ result_count?: number }>(COUNT_URL, toProjectFilters({ ...c, page: 1, perPage: 1 }));
    return data.result_count ?? 0;
  }
  if (c.budget.length > 1) {
    const pool = await budgetFreePool(c);
    if (pool) {
      // The backend's merged budget range (the one bound or two that toProjectFilters sends) keeps only
      // projects with a sale price text; the tier check below already implies the rest of that range.
      const body = toProjectFilters(c);
      const bounded = "budget_min" in body || "budget_max" in body;
      return pool.filter((p) => (!bounded || p.priced) && passesLocalChecks(p, c)).length;
    }
  }
  // These need the full download, which the search then reuses (same cache).
  return (await allMatching(c)).filter((p) => passesLocalChecks(p, c)).length;
}

/** What a count needs of a project: its price range, possession year and whether the backend prices it. */
type CountRow = Pick<Project, "priceFrom" | "priceTo" | "possessionYear"> & { priced: boolean };

/**
 * Budget-free pools for the Budget dialog's live count, shared by every visitor for a few minutes.
 * Ticking budget tiers used to download every matching project again for each new combination (the
 * backend takes one merged range, and each merged range is a new download of up to 60 pages), so a
 * run of ticks took ~1 s each and queued behind each other. The pool is the same search without a
 * budget, downloaded once; every tier combination is then counted from it in memory, to the same
 * number (checked against the backend for every city, status and tier combination tried).
 * Only the few fields a count reads are kept.
 */
const countPools = sharedCache("projectCountPools.v1", 25);

function budgetFreePool(c: ProjectSearchCriteria): Promise<CountRow[] | null> {
  // Sort and paging don't change which projects match; possession years aren't sent to the backend.
  const body = { ...toProjectFilters({ ...c, budget: [], sort: "latest", page: 1, perPage: PAGE_SIZE }), page: 1, pageSize: PAGE_SIZE };
  return countPools.get(`pool|${JSON.stringify(body)}`, TTL_MS, () =>
    withDownloadSlot(async () => {
      const first = await postFilters(body, PAGE_TIMEOUT_MS);
      const total = first.result_count ?? 0;
      // Past the download cap the pool would be cut short: those keep the per-range download.
      if (total > MAX_PROJECTS) return null;
      const pageCount = Math.ceil(total / PAGE_SIZE);
      const pages = [first];
      for (let next = 2; next <= pageCount; next += PAGE_CONCURRENCY) {
        const batch = Array.from({ length: Math.min(PAGE_CONCURRENCY, pageCount - next + 1) }, (_, i) => postFilters({ ...body, page: next + i }, PAGE_TIMEOUT_MS));
        pages.push(...(await Promise.all(batch)));
      }
      return pages.flatMap((p) =>
        (p.data ?? []).map((row): CountRow => {
          const { priceFrom, priceTo, possessionYear } = toProject(row, c.city, statusFor(c));
          return { priceFrom, priceTo, possessionYear, priced: !!row.sale_range?.trim() };
        }),
      );
    }),
  );
}

/**
 * The cards' per-configuration ranges (the "Details" table), as rezide.in loads them: one
 * batched POST /Inventory/project/ids for the page. Those records hold the developer's bank
 * details, so only the ranges are copied. A failure leaves the cards without the table.
 */
async function withConfigurations(items: Project[], fromService = usesFrontendService("projects")): Promise<Project[]> {
  // The frontend service's cards already carry the Details table, video and 360° tour.
  if (fromService) return items;
  const ids = [...new Set(items.map((p) => p.id).filter((id) => BACKEND_ID_PATTERN.test(id)))];
  if (ids.length === 0) return items;
  try {
    const extras = await cardExtras(ids);
    return items.map((p) => {
      const extra = extras.get(p.id);
      return extra ? { ...p, ...extra } : p;
    });
  } catch {
    return items;
  }
}

type CardExtra = Partial<Pick<Project, "configurationPlans">> & ReturnType<typeof projectMediaOf>;
/**
 * Each project's card extras (price table, video, 360° tour), shared by every visitor for a few
 * minutes. The backend builds them with a tower query per project and nothing cached them, so
 * every search, developer and project page re-ran up to 50 of those (API inspection J-06). Only
 * the projects not already kept are asked for, in one batched request. Only the copied fields
 * are kept (the records hold the developer's bank details).
 */
const CARD_EXTRAS_TTL_MS = 10 * 60_000;
const cardExtrasCache = sharedCache("projectCardExtras.v1", 3000);

async function cardExtras(ids: string[]): Promise<Map<string, CardExtra | null>> {
  type Row = Parameters<typeof toConfigurationPlans>[0] & Parameters<typeof projectMediaOf>[0] & { _id?: string };
  let batch: Promise<Map<string, CardExtra>> | undefined;
  const load = () =>
    (batch ??= api.post<{ data?: Row[] }>("/Inventory/project/ids", { projectIds: missing }).then(({ data }) => {
      const out = new Map<string, CardExtra>();
      for (const row of data.data ?? []) {
        if (!row?._id) continue;
        const plans = toConfigurationPlans(row);
        // The same rows carry the video and the 360° tour (the card's buttons, as on rezide.in).
        out.set(String(row._id), { ...projectMediaOf(row), ...(plans.length ? { configurationPlans: plans } : {}) });
      }
      return out;
    }));
  const now = Date.now();
  // Which ids aren't kept yet: a get() for those calls the loader, which joins the one batch.
  const missing: string[] = [];
  const entries = ids.map((id) => cardExtrasCache.get<CardExtra | null>(`extra|${id}`, CARD_EXTRAS_TTL_MS, () => {
    missing.push(id);
    return Promise.resolve().then(load).then((found) => found.get(id) ?? null);
  }, now));
  const values = await Promise.all(entries);
  return new Map(ids.map((id, i) => [id, values[i]]));
}

/**
 * Compare Project's "Select project" list, as rezide.in asks for it: the backend's first page
 * (10) of projects matching any of the locality and name typed, or the latest with neither.
 */
export async function findProjectsByNames(names: string[]): Promise<{ id: string; name: string }[]> {
  const terms = names.map((n) => n.trim()).filter(Boolean).slice(0, 2);
  // Every project page's Compare section asks for "the latest 10" (no terms) on load, so the answers
  // are shared by every visitor for a few minutes; a failure isn't kept (FE-19).
  return pickerSearches.get(`by-names|${JSON.stringify(terms)}`, PICKER_SEARCH_TTL_MS, async () => {
    const { data } = await api.post<ProjectPage>(FILTER_URL, { project_names_localities_subRegions: terms });
    return (data.data ?? []).flatMap((r) => (r._id && r.project_name ? [{ id: String(r._id), name: r.project_name.trim() }] : []));
  });
}

/**
 * A project's developer id, for the search card's developer link. The frontend service's cards
 * don't carry it, so it's read only when the link is clicked, from the backend's search row
 * (which does), and shared by every visitor for a few minutes. Undefined when the row has none
 * (also kept, so an unknown project isn't asked for again); a failure isn't kept and rejects.
 */
const PROJECT_DEVELOPER_TTL_MS = 10 * 60_000;
/** A click waits on this lookup; past this the link falls back rather than hang. */
const PROJECT_DEVELOPER_TIMEOUT_MS = 5_000;
const projectDevelopers = sharedCache("projectDevelopers.v1", 2000);
export function findProjectDeveloperId(projectId: string): Promise<string | undefined> {
  return projectDevelopers.get(`developer|${projectId}`, PROJECT_DEVELOPER_TTL_MS, async () => {
    const { data } = await api.post<{ data?: { _id?: string; developer_id?: string | { _id?: string } }[] }>(
      FILTER_URL,
      { page: 1, pageSize: 1, ids: [projectId] },
      { timeout: PROJECT_DEVELOPER_TIMEOUT_MS },
    );
    const row = (data.data ?? []).find((r) => String(r._id) === projectId);
    const id = typeof row?.developer_id === "object" ? row.developer_id?._id : row?.developer_id;
    return id && BACKEND_ID_PATTERN.test(String(id)) ? String(id) : undefined;
  });
}

/** Specific projects, in the given city. */
export async function getProjectsByIds(ids: string[], city: string): Promise<Paginated<Project>> {
  if (ids.length === 0) return { items: [], total: 0, page: 1, perPage: 1, pageCount: 1 };
  if (usesFrontendService("projects")) {
    const [cards, cityOf] = await Promise.all([serviceProjectsByIds(ids), projectCityLookup()]);
    const items = cards.map((card) => toServiceProject(card, city, withSearchCity(cityOf, city)));
    return { items, total: items.length, page: 1, perPage: ids.length, pageCount: 1 };
  }
  const [page, cityOf] = await Promise.all([api.post<ProjectPage>(FILTER_URL, { page: 1, pageSize: ids.length, ids }).then((r) => r.data), projectCityLookup()]);
  const items = (page.data ?? []).map((row) => toProject(row, city, undefined, withSearchCity(cityOf, city)));
  return { items, total: items.length, page: 1, perPage: ids.length, pageCount: 1 };
}

/* ---------------- Details ---------------- */

/** How many similar and nearby projects a detail page shows. */
const RELATED_COUNT = 6;
/** The most listings a project page lists per purpose. */
const MAX_LISTINGS = 100;
/**
 * Whether the project page shows its "Available apartments" section. That section is commented
 * out in src/features/projects/project-detail.tsx, so its listings (up to 100 for sale and 100 for
 * rent, 2–4 backend calls) aren't loaded: nothing on the page reads them (performance audit
 * PERF-05). Turn this on together with that section.
 */
const SHOW_PROJECT_UNITS = false;

/** A project's listings. The backend's project_id filter misses listings here, so they're found by name, and kept by id. */
export async function listingsOf(projectId: string, projectName: string): Promise<Property[]> {
  if (usesFrontendService("listings")) {
    const purpose = async (intent: Intent) => {
      const out: Property[] = [];
      // The service pages at most 50: two pages make the same 100.
      for (let page = 1; page <= MAX_LISTINGS / 50; page++) {
        const { data } = await frontendService.get<{ data?: ServiceListingCard[]; meta?: { pageCount: number } }>("/v2/customers/listings", {
          params: { project: [projectName], purpose: intent === "rent" ? "rent" : "sale", perPage: 50, page },
        });
        out.push(...(data.data ?? []).map(toServiceProperty));
        if (!data.meta || page >= data.meta.pageCount) break;
      }
      return out.filter((l) => l.projectId === projectId);
    };
    const [sale, rent] = await Promise.all([purpose("buy"), purpose("rent")]);
    return [...sale, ...rent];
  }
  const purpose = async (intent: Intent) => {
    const { data } = await api.post<BackendListingPage>("/inventory/Listing/mobile/all", {
      page: 1,
      pageSize: MAX_LISTINGS,
      project_names_localities: [projectName],
      property_purpose: [intent === "rent" ? "rent" : "sale"],
    });
    return (data.data ?? []).map(toProperty).filter((l) => l.projectId === projectId);
  };
  const [sale, rent] = await Promise.all([purpose("buy"), purpose("rent")]);
  return [...sale, ...rent];
}

const orEmpty = <T,>(fallback: T) => (): T => fallback;

/* ---------------- Detail cache (incident review FE-4) ---------------- */

/** How long a project's detail is reused for every visitor. Admin edits show within this time. */
const DETAIL_TTL_MS = 10 * 60_000;
/** Details made while the city index builds (URLs may lack their city) are kept only briefly. */
const DETAIL_PROVISIONAL_TTL_MS = 30_000;
/** An unknown project id is remembered this long, so repeated hits on it don't reach the backend. */
const DETAIL_NOT_FOUND_TTL_MS = 60_000;
/** Projects kept; the least recently used is dropped first. */
const DETAIL_MAX_ENTRIES = 300;

type DetailEntry = {
  value: Promise<ProjectDetail>;
  /** Set when the load finished; until then the entry is shared by everyone who asks. */
  doneAt?: number;
  ttl: number;
};
/** On globalThis so every route bundle in the process shares one cache (FE-6). */
const DETAIL_KEY = Symbol.for("rezide.projectDetail.v1");
const detailStore = globalThis as typeof globalThis & { [DETAIL_KEY]?: Map<string, DetailEntry> };
const detailCache = (detailStore[DETAIL_KEY] ??= new Map<string, DetailEntry>());

/**
 * One project for the detail page, shared by every visitor for DETAIL_TTL_MS: a page view used to
 * cost ~15 backend calls each time. Visitors who arrive while it loads share that one load.
 * Failures aren't kept (the next visitor tries again), except a 404, kept for a minute.
 */
function cachedProjectDetail(id: string, now = Date.now()): Promise<ProjectDetail> {
  const hit = detailCache.get(id);
  if (hit && (hit.doneAt === undefined || now - hit.doneAt < hit.ttl)) {
    // Least recently used order: a read moves the entry to the end.
    detailCache.delete(id);
    detailCache.set(id, hit);
    return hit.value;
  }
  const value = loadProjectDetail(id);
  const entry: DetailEntry = { value, ttl: DETAIL_TTL_MS };
  detailCache.delete(id);
  detailCache.set(id, entry);
  while (detailCache.size > DETAIL_MAX_ENTRIES) detailCache.delete(detailCache.keys().next().value as string);
  value.then(
    () => {
      entry.doneAt = Date.now();
      entry.ttl = isProjectCityIndexReady() ? DETAIL_TTL_MS : DETAIL_PROVISIONAL_TTL_MS;
    },
    (error: unknown) => {
      if (error instanceof ApiError && error.status === 404) {
        entry.doneAt = Date.now();
        entry.ttl = DETAIL_NOT_FOUND_TTL_MS;
      } else if (detailCache.get(id) === entry) {
        detailCache.delete(id);
      }
    },
  );
  return value;
}

/** One project for the detail page. A missing project rejects with a 404. */
export const getProjectDetail = cacheDetail((id: string): Promise<ProjectDetail> => cachedProjectDetail(id));

/** Loads one project's detail from the backend (~15 calls). Use getProjectDetail, which caches it. */
const loadProjectDetail = async (id: string): Promise<ProjectDetail> => {
  // Checked first: the backend's detail endpoint answers an unknown id with a server error.
  const missing = () => new ApiError("This project doesn't exist or is no longer live.", 404);
  if (!BACKEND_ID_PATTERN.test(id)) throw missing();
  const { project, similarIds, place, localityName } = usesFrontendService("project-detail") ? await serviceDetailBase(id) : await backendDetailBase(id);

  const [listings, landmarks, locality, similar, nearby, developer] = await Promise.all([
    SHOW_PROJECT_UNITS ? listingsOf(id, project.name).catch(orEmpty<Property[]>([])) : Promise.resolve<Property[]>([]),
    fetchLandmarks(id).catch(orEmpty(undefined)),
    localityName ? findLocality(localityName).catch(orEmpty(null)) : Promise.resolve(null),
    getProjectsByIds(similarIds, project.city).then((p) => p.items).catch(orEmpty<Project[]>([])),
    // Near by: rezide.in searches the project's sub-region.
    place ? nearbyProjects(place, project.city, id).catch(orEmpty<Project[]>([])) : Promise.resolve<Project[]>([]),
    developerStats(project).catch(orEmpty(undefined)),
  ]);
  const similarOnly = similar.filter((s) => !nearby.some((n) => n.id === s.id));
  // The cards' Details tables: one batched request for both rails.
  const withRanges = await withConfigurations([...similarOnly, ...nearby]);
  return {
    project: { ...project, landmarks, localityPhoto: locality?.photo ?? undefined, localityId: locality?.id, localitySlug: locality?.slug },
    listings,
    similar: withRanges.slice(0, similarOnly.length),
    nearby: withRanges.slice(similarOnly.length),
    developer,
  };
};

type DetailBase = { project: Project; similarIds: string[]; place?: string; localityName?: string };

/** The project itself from the Rezide backend: its search row, then its detail record. */
async function backendDetailBase(id: string): Promise<DetailBase> {
  const missing = () => new ApiError("This project doesn't exist or is no longer live.", 404);
  const rows = await getProjectsByIds([id], "");
  const row = rows.items.find((p) => p.id === id);
  if (!row) throw missing();
  const { data: detail } = await api.get<BackendProjectDetail>(`/Inventory/project/${encodeURIComponent(id)}`);
  if (!detail.project) throw missing();
  const project = withProjectDetail(row, detail);
  const address = detail.project.locality_and_address?.address;
  return {
    project,
    similarIds: (detail.project.similar_projects ?? []).flatMap((s) => (s.value && s.value !== id ? [s.value] : [])).slice(0, RELATED_COUNT),
    place: address?.sub_region?.trim() || project.locality,
    localityName: address?.locality,
  };
}

/** The project itself from the frontend service: one read (it only answers for live projects). */
async function serviceDetailBase(id: string): Promise<DetailBase> {
  const found = await serviceProjectDetail(id, await projectCityLookup());
  if (!found) throw new ApiError("This project doesn't exist or is no longer live.", 404);
  return {
    project: found.project,
    similarIds: found.similarIds.filter((s) => s !== id).slice(0, RELATED_COUNT),
    place: found.subRegion?.trim() || found.project.locality,
    localityName: found.localityName,
  };
}

/** Near by: rezide.in searches the project's sub-region (newest first). */
async function nearbyProjects(place: string, city: string, id: string): Promise<Project[]> {
  const cityOf = await projectCityLookup();
  if (usesFrontendService("projects")) {
    const page = await serviceProjectPage({ q: place, perPage: RELATED_COUNT + 1, sort: "latest" });
    return page.data.map((card) => toServiceProject(card, city, cityOf)).filter((p) => p.id !== id).slice(0, RELATED_COUNT);
  }
  const p = await postFilters({ page: 1, pageSize: RELATED_COUNT + 1, city: [], project_names_localities_subRegions: [place], subRegions: [], project_age: [], views: [], sortBy: "Latest", ids: [] });
  return (p.data ?? []).map((r) => toProject(r, city, undefined, cityOf)).filter((p2) => p2.id !== id).slice(0, RELATED_COUNT);
}

/** How many projects the developer's counts are read from (rezide.in reads one page of 50). */
const DEVELOPER_PAGE = 50;

/**
 * A developer's projects as the search finds them by name (the developer page and the About
 * Developer counts ask the same thing), shared by every visitor for a few minutes: every developer
 * page view used to run it (API inspection J-30).
 */
type DeveloperPage = ProjectPage & { cards?: ServiceProjectCard[] };
const developerSearch = (name: string): Promise<DeveloperPage> =>
  pickerSearches.get(`developer-projects|${name.trim()}`, PICKER_SEARCH_TTL_MS, () => usesFrontendService("projects")
    ? serviceProjectPage({ q: name.trim(), perPage: DEVELOPER_PAGE, sort: "latest" }).then((p) => ({ data: p.data.map(toProjectRow), result_count: p.meta.total, cards: p.data }))
    : postFilters({
    page: 1,
    pageSize: DEVELOPER_PAGE,
    city: [],
    project_names_localities_subRegions: [name.trim()],
    subRegions: [],
    project_age: [],
    views: [],
    sortBy: "Latest",
    ids: [],
  }));

/**
 * The About developer counts, worked out as rezide.in does: the backend has no developer
 * filter, so projects are searched by the developer's name. The total is the search's
 * count; the statuses are counted on its first page of 50.
 */
async function developerStats(project: Project): Promise<DeveloperStats | undefined> {
  const name = project.developerProfile?.name || project.developer;
  if (!name.trim()) return undefined;
  const page = await developerSearch(name);
  const statuses = (page.data ?? []).map((r) => r.status?.trim().toLowerCase());
  const count = (s: string) => statuses.filter((v) => v === s).length;
  return {
    total: page.result_count ?? 0,
    rtm: count("ready to move"),
    uc: count("under construction"),
    nl: count("new launch"),
    cities: project.developerProfile?.cities?.length ? project.developerProfile.cities : [project.city],
  };
}

/** A developer's projects for their page, by the backend's status (rezide.in's four tabs). */
export type DeveloperProjects = { total: number; all: Project[]; rtm: Project[]; uc: Project[]; nl: Project[] };

/**
 * rezide.in's "Projects By {developer}": the first 50 projects found by the developer's name,
 * with the cards' Details tables. The total is the search's count; each tab takes the projects
 * the backend words with that status.
 */
/** `city`: shown on cards whose search row names none (the developer's city). */
export async function getDeveloperProjects(name: string, city = ""): Promise<DeveloperProjects> {
  const empty = { total: 0, all: [], rtm: [], uc: [], nl: [] };
  if (!name.trim()) return empty;
  const page = await developerSearch(name);
  const rows = page.data ?? [];
  const cityOf = await projectCityLookup();
  const all = page.cards
    ? page.cards.map((card) => toServiceProject(card, city, cityOf))
    : await withConfigurations(rows.map((r) => toProject(r, r.city?.trim() || city, undefined, cityOf)));
  const withStatus = (s: string) => all.filter((_, i) => rows[i].status?.trim().toLowerCase() === s);
  return { total: page.result_count ?? 0, all, rtm: withStatus("ready to move"), uc: withStatus("under construction"), nl: withStatus("new launch") };
}

/** The project on a listing page, with its listing counts. A failure never fails the listing. */
export async function findListingProject(projectId: string | undefined, city: string) {
  if (!projectId) return { project: null, projectStock: undefined };
  // Shared by every visitor for a few minutes (FE-18). Cached before the catches, so a failure isn't kept.
  const rowsPromise = listingExtras
      .get(`project|${projectId}|${city}`, LISTING_EXTRAS_TTL_MS, () =>
        api.post<{ data?: BackendProjectRow[] }>("/Inventory/project/ids", { projectIds: [projectId] })
          .then(({ data }) => ({ items: (Array.isArray(data.data) ? data.data : []).map(row => toListingProject(row, city)) })))
      .catch(() => null);
  const stockPromise = usesFrontendService("listings")
    ? rowsPromise.then(async rows => {
      const project = rows?.items.find(p => p.id === projectId);
      if (!project) return undefined;
      const criteria = defaultPropertyCriteria({
        city: project.city,
        q: project.name,
        category: "homes",
        availability: [AVAILABLE_LISTING_STATUS_ID],
      });
      const [rent, sale] = await Promise.all([
        countPropertyListings({ ...criteria, intent: "rent" }),
        countPropertyListings({ ...criteria, intent: "buy" }),
      ]);
      return { sale, rent };
    }).catch(() => undefined)
    : listingExtras
      .get(`project-stock|${projectId}`, LISTING_EXTRAS_TTL_MS, () =>
        api
          .post<{ result_sale?: number; result_rent?: number }>("/inventory/Listing/mobile/filter/count", { project_id: [projectId] })
          .then(({ data }) => ({ sale: data.result_sale ?? 0, rent: data.result_rent ?? 0 })))
      .catch(() => undefined);
  const [rows, stock] = await Promise.all([rowsPromise, stockPromise]);
  return { project: rows?.items.find((p) => p.id === projectId) ?? null, projectStock: stock };
}
