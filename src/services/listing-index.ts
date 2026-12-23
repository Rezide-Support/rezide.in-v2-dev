import { setBounded } from "@/lib/bounded-cache";
import { MAX_PAGE_SIZE } from "@/lib/api/page-size";
import { ApiError, api } from "@/lib/api/client";
import { ALL_CITIES } from "@/lib/constants";
import { defaultPropertyCriteria } from "@/features/search/criteria";
import type { Intent, Property, PropertyCategory } from "@/types/models";
import { toBackendCity } from "./locations";
import { toListingFilters, toProperty, type BackendListing, type BackendListingPage } from "./property-mapper";

/*
 * Server only. Every live listing for one city, purpose and category, mapped to the UI's
 * Property and kept in memory for a few minutes. Area sorting, the map list and the drawer's
 * locality list are computed from it. A full Mumbai sale list is ~30 MB from the backend but
 * ~1 MB once mapped, so it is fetched a few pages at a time and reused rather than downloaded
 * per request. It loads only when one of those features asks for it (incident review FE-2).
 */

/**
 * How long a city's listings count as fresh. After that they're refreshed in the background.
 * 3 minutes (was 10), so filter counts, grouped views and the map list are at most ~3 minutes
 * behind the backend. Each refresh re-reads the whole city (up to 5,000 listings, ~50 backend
 * requests), so a shorter time means more of those reads while the site is in use.
 */
const TTL_MS = 3 * 60_000;
/**
 * How long older listings may still be served while the refresh runs. Loading a city
 * takes seconds (~30 MB from the backend for Mumbai sale), so nobody waits for it twice.
 */
const STALE_MS = 60 * 60_000;
/** Rows per backend request: the shared cap (src/lib/api/page-size.ts). */
const PAGE_SIZE = MAX_PAGE_SIZE;
/** Safety cap: no city has anywhere near this many live listings today. */
const MAX_LISTINGS = 5000;
/** Pages requested at once. All of them together overloaded the backend and the server's memory. */
const PAGE_CONCURRENCY = 4;
/** City × purpose × category entries kept. Evicted least recently used first. */
const MAX_ENTRIES = 30;
/** After a failed load, no new load for this key until this much time has passed. */
const FAILURE_BACKOFF_MS = 30_000;

type Entry = {
  /** When `listings` was requested. */
  at: number;
  listings: Promise<Property[]>;
  /** Set once `listings` has loaded, so a stale entry is known to be servable. */
  ready?: true;
  /** A background refresh is under way. */
  refreshing?: true;
  /** When the last background refresh failed (no new refresh until the back-off has passed). */
  failedAt?: number;
};
/**
 * Kept on globalThis: Next bundles each route handler separately, and a module-level Map
 * isn't shared between them, so one route could fill a cache another never reads.
 * One Map per server process.
 */
const GLOBAL_KEY = Symbol.for("rezide.listingIndex.v4");
const FAILURES_KEY = Symbol.for("rezide.listingIndex.failures.v1");
const store = globalThis as typeof globalThis & { [GLOBAL_KEY]?: Map<string, Entry>; [FAILURES_KEY]?: Map<string, number> };
const cache = (store[GLOBAL_KEY] ??= new Map<string, Entry>());
/**
 * Cities outside the site's list (typed into a URL). Kept apart, few and briefly, so they can't push
 * a real city out, yet a repeated one isn't downloaded in full on every request (it used to be).
 */
const OTHER_KEY = Symbol.for("rezide.listingIndex.otherCities.v1");
const otherStore = globalThis as typeof globalThis & { [OTHER_KEY]?: Map<string, { at: number; listings: Promise<Property[]> }> };
const otherCities = (otherStore[OTHER_KEY] ??= new Map());
const MAX_OTHER_ENTRIES = 10;
/** Key → when its last cold load failed. */
const failures = (store[FAILURES_KEY] ??= new Map<string, number>());

/** Cities this site lists, in the backend's spelling, lower-cased. Only these are kept in the cache. */
const KNOWN_CITIES = new Set(ALL_CITIES.map((c) => toBackendCity(c).toLowerCase()));

async function loadAll(city: string, intent: Intent, category: PropertyCategory): Promise<Property[]> {
  const body = toListingFilters(defaultPropertyCriteria({ city, intent, category, perPage: PAGE_SIZE }));
  // Each page is mapped as soon as it arrives, so its raw JSON can be freed before the next batch.
  const page = (n: number) =>
    api
      .post<BackendListingPage>("/inventory/Listing/mobile/all", { ...body, page: n, pageSize: PAGE_SIZE })
      .then((r) => r.data);

  const first = await page(1);
  const total = Math.min((intent === "rent" ? first.result_rent : first.result_sale) ?? 0, MAX_LISTINGS);
  const pageCount = Math.ceil(total / PAGE_SIZE);
  const listings = (first.data ?? []).flatMap(mapOrSkip);
  for (let next = 2; next <= pageCount; next += PAGE_CONCURRENCY) {
    const batch = Array.from({ length: Math.min(PAGE_CONCURRENCY, pageCount - next + 1) }, (_, i) =>
      page(next + i).then((p) => (p.data ?? []).flatMap(mapOrSkip)),
    );
    for (const mapped of await Promise.all(batch)) listings.push(...mapped);
  }
  return listings;
}

/** One malformed record must not empty the whole city's index: skip it and say which. */
function mapOrSkip(raw: BackendListing): Property[] {
  try {
    return [toProperty(raw)];
  } catch (error) {
    console.error("Skipped a listing the index couldn't read", { id: raw?._id, error });
    return [];
  }
}

/** Stores an entry and evicts the least recently used ones beyond MAX_ENTRIES. */
const remember = (key: string, entry: Entry, now: number) => setBounded(cache, key, entry, MAX_ENTRIES, STALE_MS, now);

/** Starts a cold load. A failure isn't kept, and blocks new loads for this key for FAILURE_BACKOFF_MS. */
function load(key: string, city: string, intent: Intent, category: PropertyCategory, now: number): Promise<Property[]> {
  const started = Date.now();
  const listings = loadAll(city, intent, category);
  const entry: Entry = { at: now, listings };
  remember(key, entry, now);
  listings.then(
    () => {
      entry.ready = true;
      failures.delete(key);
    },
    () => {
      if (cache.get(key) === entry) cache.delete(key);
      // The back-off runs from when the load failed, not when it started: a slow load can take
      // longer than the back-off itself (performance audit PERF-32).
      failures.set(key, now + (Date.now() - started));
    },
  );
  return listings;
}

/** Refreshes a stale entry in the background; the older listings keep being served until it works. */
function refresh(key: string, city: string, intent: Intent, category: PropertyCategory, hit: Entry, now: number) {
  hit.refreshing = true;
  const started = Date.now();
  const listings = loadAll(city, intent, category);
  listings.then(
    () => {
      remember(key, { at: now, listings, ready: true }, Date.now());
    },
    () => {
      delete hit.refreshing;
      // From when it failed, as in load() (PERF-32).
      hit.failedAt = now + (Date.now() - started);
    },
  );
}

/**
 * Every listing for the city, purpose and category. Fresh listings come from memory;
 * listings older than TTL_MS are still returned at once while a refresh runs in the background.
 * Cities outside the site's list are kept in a separate small cache, so a made-up city in a URL
 * can't push a real one out.
 */
export function listingIndex(city: string, intent: Intent, category: PropertyCategory = "homes", now = Date.now()): Promise<Property[]> {
  const backendCity = toBackendCity(city.trim()).toLowerCase();
  if (!KNOWN_CITIES.has(backendCity)) {
    const key = `${backendCity}|${intent}|${category}`;
    const hit = otherCities.get(key);
    if (hit && now - hit.at < TTL_MS) return hit.listings;
    const listings = loadAll(city, intent, category);
    setBounded(otherCities, key, { at: now, listings }, MAX_OTHER_ENTRIES, TTL_MS, now);
    listings.catch(() => {
      if (otherCities.get(key)?.listings === listings) otherCities.delete(key);
    });
    return listings;
  }

  const key = `${backendCity}|${intent}|${category}`;
  const hit = cache.get(key);
  if (hit) {
    // Least recently used order: a read moves the entry to the end.
    cache.delete(key);
    cache.set(key, hit);
  }
  if (hit && now - hit.at < TTL_MS) return hit.listings;
  // A first load still under way, however long it is taking: share it rather than start a second
  // one (a failed first load is removed, so an entry that isn't ready is always in flight; PERF-32).
  if (hit && !hit.ready) return hit.listings;
  if (hit?.ready && now - hit.at < STALE_MS) {
    const backingOff = hit.failedAt !== undefined && now - hit.failedAt < FAILURE_BACKOFF_MS;
    if (!hit.refreshing && !backingOff) refresh(key, city, intent, category, hit, now);
    return hit.listings;
  }
  const failedAt = failures.get(key);
  if (failedAt !== undefined && now - failedAt < FAILURE_BACKOFF_MS) {
    return Promise.reject(new ApiError("Listings are temporarily unavailable. Please try again shortly.", 503));
  }
  return load(key, city, intent, category, now);
}

/** Starts loading the city's listings without waiting. */
export function warmListingIndex(city: string, intent: Intent, category: PropertyCategory = "homes") {
  listingIndex(city, intent, category).catch(() => undefined);
}

/** Forget every cached city and failure (tests). */
export function clearListingIndex() {
  cache.clear();
  otherCities.clear();
  failures.clear();
}
