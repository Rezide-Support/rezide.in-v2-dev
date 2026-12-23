import { api } from "@/lib/api/client";
import { MAX_PAGE_SIZE } from "@/lib/api/page-size";
import { cityLabel } from "./locations";
import type { ProjectCityOf } from "./project-mapper";

/*
 * Server only (called from server branches): which city each project is filed under, for the
 * city in its SEO URL (src/lib/project-url.ts). The backend's project search rows don't name
 * their city, but its search filters by city, so this asks it once per city and remembers the
 * answer for an hour. The cities are those its locality list names (Nov 2026: 18 cities, which
 * hold 9,468 of 9,534 projects; the rest get a URL without a city).
 *
 * An in-memory cache, one per server process; requests never wait for it to build (see
 * projectCityLookup). This module is also bundled for the browser through
 * src/services/catalog.ts, where it never runs.
 */

const TTL_MS = 3 * 60 * 60_000;
/** The cities the locality list names change rarely: kept for a day, so a rebuild doesn't re-read every locality. */
const CITIES_TTL_MS = 24 * 60 * 60_000;
/** After a failed build, no new build until this much time has passed. */
const FAILURE_BACKOFF_MS = 60_000;
/** Rows per backend request: the shared cap (src/lib/api/page-size.ts). Pages are read one at a time. */
const PAGE_SIZE = MAX_PAGE_SIZE;
/** A safety stop per city (Mumbai, the largest, has ~6,100 projects). */
const MAX_PAGES = 120;
const FILTER_URL = "/Inventory/project/filter/new";

type Index = Map<string, string>;
type State = {
  /** The last index that built successfully. Kept (even past its TTL) until a new one replaces it. */
  index?: Index;
  /** When `index` finished building. */
  builtAt?: number;
  /** A build under way. Only one runs at a time. */
  building?: Promise<Index>;
  /** When the last build failed. */
  failedAt?: number;
  /** The city names, and when they were read. */
  cities?: string[];
  citiesAt?: number;
};
/**
 * Kept on globalThis: Next bundles route handlers separately, and a module-level variable would
 * give each bundle its own copy, each built separately (incident review FE-6).
 */
const STATE_KEY = Symbol.for("rezide.projectCityIndex.v2");
const store = globalThis as typeof globalThis & { [STATE_KEY]?: State };
const state = (store[STATE_KEY] ??= {});

/** Forgets the index (tests). */
export const resetProjectCityIndex = () => {
  for (const key of Object.keys(state) as (keyof State)[]) delete state[key];
};

/** The cities the backend's locality list names, as its city master spells them ("Bangalore"). */
async function cities(): Promise<string[]> {
  const names = new Set<string>();
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { data } = await api.post<{ data?: { general_information?: { city?: { name?: string } | string } }[]; result_count?: number }>(
      "/Repository/Locality/filter",
      { sub_regions: null, regions: null, searchQuery: null },
      { params: { page, pageSize: PAGE_SIZE }, timeout: 60_000 },
    );
    const rows = data.data ?? [];
    for (const row of rows) {
      const city = row.general_information?.city;
      const name = typeof city === "object" ? city?.name?.trim() : undefined;
      if (name) names.add(name);
    }
    if (rows.length < PAGE_SIZE || page * PAGE_SIZE >= Number(data.result_count)) break;
  }
  return [...names];
}

/** The ids of every project the search files under `city`. */
async function projectIdsIn(city: string): Promise<string[]> {
  const ids: string[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const body = { page, pageSize: PAGE_SIZE, city: [city], project_names_localities_subRegions: [], subRegions: [], project_age: [], views: [], sortBy: "Latest", ids: [] };
    const { data } = await api.post<{ data?: { _id?: string }[]; result_count?: number }>(FILTER_URL, body, { timeout: 60_000 });
    const rows = data.data ?? [];
    ids.push(...rows.flatMap((r) => (r._id ? [String(r._id)] : [])));
    if (rows.length < PAGE_SIZE || ids.length >= Number(data.result_count)) break;
  }
  return ids;
}

/** The city names, re-read at most once a day. */
async function knownCities(now = Date.now()): Promise<string[]> {
  if (state.cities?.length && state.citiesAt !== undefined && now - state.citiesAt < CITIES_TTL_MS) return state.cities;
  const names = await cities();
  state.cities = names;
  state.citiesAt = now;
  return names;
}

async function build(): Promise<Index> {
  const index: Index = new Map();
  // One city at a time, one page at a time: a steady trickle of small requests rather than a burst
  // (requests never wait for this build, see projectCityLookup).
  for (const city of await knownCities()) {
    for (const id of await projectIdsIn(city)) if (!index.has(id)) index.set(id, cityLabel(city));
  }
  return index;
}

const unknownCity: ProjectCityOf = () => undefined;
const lookupOf = (index: Index): ProjectCityOf => (id) => index.get(id);

/** Starts a build unless one is running. A success replaces the index; a failure keeps the old one. */
function startBuild(now: number): Promise<Index> {
  if (state.building) return state.building;
  const started = Date.now();
  const building = build();
  state.building = building;
  building.then(
    (index) => {
      state.index = index;
      // Timed from when the build finished, not when it started: a build takes minutes, and its
      // failure back-off must not have run out before it even fails (performance audit PERF-32).
      state.builtAt = now + (Date.now() - started);
      delete state.failedAt;
    },
    () => {
      state.failedAt = now + (Date.now() - started);
    },
  ).finally(() => {
    if (state.building === building) delete state.building;
  });
  return building;
}

/** True once an index has been built, so project URLs carry their city. */
export const isProjectCityIndexReady = () => state.index !== undefined;

/**
 * The city each project is filed under ("Mumbai", "Bengaluru"), as a lookup by project id.
 *
 * Requests never wait for the index (incident review FE-5): building it downloads every project
 * (~9,500) and takes seconds. Until the first build finishes, the lookup knows no cities and
 * callers fall back to the city they searched in (or a URL without a city). An expired index is
 * still served while one refresh runs in the background, and a failed refresh keeps it. After a
 * failure, nothing is rebuilt for FAILURE_BACKOFF_MS.
 *
 * `wait`: wait for a build in progress (the sitemap, which must list final URLs). Never fails.
 */
export async function projectCityLookup({ wait = false, now = Date.now() }: { wait?: boolean; now?: number } = {}): Promise<ProjectCityOf> {
  const fresh = state.index !== undefined && state.builtAt !== undefined && now - state.builtAt < TTL_MS;
  const backingOff = state.failedAt !== undefined && now - state.failedAt < FAILURE_BACKOFF_MS;
  if (!fresh && !backingOff) startBuild(now).catch(() => undefined);
  if (state.index) return lookupOf(state.index);
  if (wait && state.building) {
    try {
      return lookupOf(await state.building);
    } catch {
      return unknownCity;
    }
  }
  return unknownCity;
}

/** `cityOf`, falling back to `city` (the city a search was filtered by) for projects it doesn't know yet. */
export const withSearchCity = (cityOf: ProjectCityOf, city: string): ProjectCityOf =>
  city.trim() ? (id) => cityOf(id) ?? city.trim() : cityOf;
