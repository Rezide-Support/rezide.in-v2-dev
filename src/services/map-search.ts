import type { Intent, LatLng, PropertyCategory, PropertySearchCriteria } from "@/types/models";
import { BACKEND_ID_PATTERN } from "@/lib/ids";
import { ApiError } from "@/lib/api/client";
import { backOff, expandBbox, isBackingOff, readCache, shared, writeCache, type BBox } from "./map-request-policy";
import { SALE_BHK_OPTIONS, SALE_FURNISHING_ID_TO_LABEL, SALE_FURNISHING_OPTIONS, SALE_LISTING_OPTIONS, SALE_PROPERTY_TYPES } from "@/features/search/sale-filter-options";

/*
 * Map markers from the Spatial Search API (v1): for the part of the map in view,
 * listings grouped into clusters, project groups and single listings. Called
 * straight from the browser, as GeoEstate does (geo_estate_new/src/services/
 * properties.js), so the service must allow this site's origin in its CORS list.
 */

export type { BBox };

/**
 * The service. NEXT_PUBLIC_SPATIAL_API_URL overrides it for another environment.
 */
export const SPATIAL_API_URL = (process.env.NEXT_PUBLIC_SPATIAL_API_URL || "https://si.rezide.in")
  .trim()
  .replace(/\/+$/, "");

/** H3 + Supercluster below zoom 13, Supercluster above (GeoEstate's default "ALGORITHM_1"). */
const ENDPOINT = "/v1/locations/search-hybrid";
export const MAX_MAP_ZOOM = 18;
/**
 * Farthest the properties map zooms out: about the whole of India and its neighbours on a
 * desktop map (≈ 97° of longitude at 1100 px), so it never shows the whole world. Panning stays free.
 */
export const MIN_MAP_ZOOM = 4;
/** The service groups up to zoom 24, past what map tiles allow: the deepest map zoom asks for its deepest split. */
const MAX_API_ZOOM = 24;
const RADIUS = 64;
export const MAP_LIMIT = 5000;
/** A map request that takes longer than this is abandoned. */
const FETCH_TIMEOUT_MS = 10_000;
/**
 * Server only: most map requests in flight at once in this process. Above it, a request gets a
 * quick 503 instead of waiting in an unbounded queue (incident review FE-3).
 */
const SERVER_MAX_IN_FLIGHT = 20;
const isServer = typeof window === "undefined";
let serverInFlight = 0;

/** A quick 503 for the server's map list: the browser shows its error state and can retry. */
const busy = (message: string) => new ApiError(message, 503);

export type ClusterItem = { bounds?: BBox; expansionZoom?: number | null; listings?: ProjectListing[]; type: "cluster"; clusterId: string; count: number; lat: number; lng: number };
/** A listing a project pin carries. */
export type ProjectListing = { listingId?: string; title: string; listingType?: string; price?: number | string; lat?: number; lng?: number };
export type ProjectItem = { type: "project"; expansionZoom?: number | null; minPrice?: number; projectId: string; projectName?: string; count: number; clusterId?: string; lat: number; lng: number; listings?: ProjectListing[] };
export type ListingItem = {
  type: "listing";
  listingType?: string;
  listingId?: string;
  title: string;
  price?: number | string;
  lat: number;
  lng: number;
  /* Shown in the popup when the service sends them. */
  locality?: string;
  city?: string;
  address?: string;
  bedrooms?: number;
  bhk?: string;
  area?: number;
  area_unit?: string;
};
export type MapItem = ClusterItem | ProjectItem | ListingItem;

type SearchData = { algorithm?: string; zoom?: number; count?: number; items: MapItem[] };

export type MapResult = {
  /** Markers inside the view. */
  items: MapItem[];
  /** Listings behind those markers (each listing counted once). */
  count: number;
  /** True when the fetched area hit the service's limit, so some listings were left out. */
  capped: boolean;
};

/**
 * Filters the Spatial Search API supports (v1): type, intend, propertyType, bhk,
 * furnishing, listingWith, minPrice and maxPrice. Values within one group are sent
 * comma-separated (OR); groups combine with AND. Furnishing is chosen by id in the
 * UI and sent to the service as its label.
 */
export const SPATIAL_FILTER_OPTIONS = {
  unitTypes: SALE_PROPERTY_TYPES.map(({ value }) => value),
  bhk: SALE_BHK_OPTIONS,
  furnishing: SALE_FURNISHING_OPTIONS.map(({ value }) => value),
  media: SALE_LISTING_OPTIONS,
} satisfies Partial<Record<keyof PropertySearchCriteria, string[]>>;

export const SPATIAL_FILTER_KEYS = ["propertyType", "bhk", "furnishing", "listingWith"] as const;
type SpatialGroups = Partial<Record<typeof SPATIAL_FILTER_KEYS[number], string>>;
export type MapFilters = SpatialGroups & BoundaryFilter & { type?: "home" | "office" | "retail" | "industrial" | "land"; intend?: Intent; minPrice?: number; maxPrice?: number };

/*
 * The map's one active area, shared by the markers, the list beside the map and the filter
 * drawer's count: the city's official boundary, a shape drawn on the map, or neither (the map
 * view alone). The service does the point-in-polygon test, so clusters, counts and the list agree.
 */
export type MapBoundary = { kind: "city" } | { kind: "polygon"; points: LatLng[] } | { kind: "none" };
/** How the service is told the area: `cityBoundary` (a city name) or `polygon` (`lng,lat;…`). */
export type BoundaryFilter = { cityBoundary?: string; polygon?: string };
export const BOUNDARY_KEYS = ["cityBoundary", "polygon"] as const;

/** A city's boundary from the service: GeoJSON Polygon or MultiPolygon, coordinates [lng, lat]. */
export type CityBoundary = {
  city: string;
  name: string;
  displayName: string;
  osmId: string;
  level: string;
  bbox: [number, number, number, number];
  /** The exact boundary, which searches use. */
  geometry: BoundaryGeometry;
  /** A smoothed outline for drawing (no staircase zig-zags); absent from older services. */
  displayGeometry?: BoundaryGeometry;
};
type BoundaryGeometry = { type: "Polygon"; coordinates: [number, number][][] } | { type: "MultiPolygon"; coordinates: [number, number][][][] };
/** Changes whenever the boundary response changes, so a browser-cached older response isn't reused (2: displayGeometry; 3: less smoothing). */
const BOUNDARY_RESPONSE_VERSION = "3";

/** `lng,lat;lng,lat;…` at 6 decimals (≈ 0.1 m), the service's `polygon` format. */
export const encodePolygon = (points: LatLng[]) => points.map(([lat, lng]) => `${lng.toFixed(6)},${lat.toFixed(6)}`).join(";");

/**
 * The request parameters for the active area. A city boundary applies only once it has loaded
 * (`cityAvailable`); a city without one searches the whole map, as before.
 */
export function boundaryFilter(boundary: MapBoundary, city: string, cityAvailable: boolean): BoundaryFilter {
  if (boundary.kind === "polygon") return { polygon: encodePolygon(boundary.points) };
  if (boundary.kind === "city" && cityAvailable) return { cityBoundary: city };
  return {};
}

/** Not found: the city has no boundary to show. Other failures may pass, so they are retried. */
export class BoundaryNotFoundError extends Error {}

/** The city's boundary, to draw on the map. */
export async function fetchCityBoundary(city: string, signal?: AbortSignal): Promise<CityBoundary> {
  // The caller's signal and a timeout, without AbortSignal.any (not in every supported browser).
  const controller = new AbortController();
  const abort = () => controller.abort(signal?.reason);
  signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(() => controller.abort(new Error(`The ${city} boundary took too long to load.`)), FETCH_TIMEOUT_MS);
  const response = await fetch(`${SPATIAL_API_URL}/v1/locations/boundary?${new URLSearchParams({ city, v: BOUNDARY_RESPONSE_VERSION })}`, { method: "GET", signal: controller.signal })
    .finally(() => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
    });
  if (response.status === 404) throw new BoundaryNotFoundError(`No boundary is available for ${city}.`);
  if (!response.ok) throw new Error(`Couldn't load the ${city} boundary (HTTP ${response.status}).`);
  const body = (await response.json()) as { success?: boolean; data?: CityBoundary };
  const geometry = body.data?.geometry;
  if (!body.success || !geometry || (geometry.type !== "Polygon" && geometry.type !== "MultiPolygon")) throw new Error(`The ${city} boundary couldn't be read.`);
  return body.data!;
}
const MAP_TYPES: Record<PropertyCategory, NonNullable<MapFilters["type"]>> = { homes: "home", offices: "office", retail: "retail", industrial: "industrial", land: "land" };
type SpatialCriteria = Pick<PropertySearchCriteria, "category" | "intent" | "budgetMin" | "budgetMax"> & Partial<PropertySearchCriteria>;
const FURNISHING_LABEL_TO_ID = Object.fromEntries(SALE_FURNISHING_OPTIONS.map(({ value, label }) => [label, value]));
const furnishingId = (value: string) => FURNISHING_LABEL_TO_ID[value] ?? value;
const furnishingLabel = (value: string) => SALE_FURNISHING_ID_TO_LABEL[value] ?? value;

/** Only documented map filters participate; directory-only filters must not change map counts. */
export function spatialCriteriaFor(criteria: PropertySearchCriteria): PropertySearchCriteria {
  const result = { ...criteria, localities: [], projects: [], availability: [], bathrooms: [], balconies: [], parking: [], facing: [], buildingTypes: [], buildingAges: [], preferredApartment: [], floorRanges: [], timeOnRezide: [], areaMin: undefined, areaMax: undefined };
  for (const key of Object.keys(SPATIAL_FILTER_OPTIONS) as (keyof typeof SPATIAL_FILTER_OPTIONS)[]) {
    const options: readonly string[] = SPATIAL_FILTER_OPTIONS[key];
    result[key] = [...new Set(criteria[key].map(value => key === "furnishing" ? furnishingId(value) : value).filter(value => options.includes(value)))];
  }
  return result;
}

export function mapFiltersFor(criteria: SpatialCriteria): MapFilters {
  const filters: MapFilters = { type: MAP_TYPES[criteria.category], intend: criteria.intent, minPrice: criteria.budgetMin, maxPrice: criteria.budgetMax };
  const groups = { propertyType: criteria.unitTypes, bhk: criteria.bhk, furnishing: criteria.furnishing?.map(furnishingLabel), listingWith: criteria.media };
  for (const key of SPATIAL_FILTER_KEYS) {
    const values = [...new Set(groups[key]?.filter(Boolean) ?? [])].sort();
    if (values.length) filters[key] = values.join(",");
  }
  return filters;
}
export type MapView = MapFilters & { bbox: BBox; zoom: number; focus?: string };

/** Markers for the view. `fresh` skips the response cache ("Try again"). */
export async function searchMap(view: MapView, signal?: AbortSignal, { fresh = false } = {}): Promise<MapResult> {
  signal?.throwIfAborted();
  const zoom = Math.round(view.zoom);
  const requestZoom = zoom >= MAX_MAP_ZOOM ? MAX_API_ZOOM : zoom;
  // Grouping depends only on zoom, so a response for larger bounds at the same zoom serves any view inside them.
  const scope = JSON.stringify([ENDPOINT, requestZoom, view.focus, view.type, view.intend, view.minPrice, view.maxPrice, ...SPATIAL_FILTER_KEYS.map(key => view[key]), ...BOUNDARY_KEYS.map(key => view[key])]);
  let data = fresh ? null : readCache<SearchData>(scope, view.bbox);
  if (!data) {
    const fetchBbox = expandBbox(view.bbox, zoom);
    const params = new URLSearchParams({
      bbox: fetchBbox.map((v) => v.toFixed(6)).join(","),
      zoom: String(requestZoom),
      radius: String(RADIUS),
      limit: String(MAP_LIMIT),
      mapMaxZoom: String(MAX_MAP_ZOOM),
    });
    if (view.focus) params.set("focus", view.focus);
    if (view.type) params.set("type", view.type);
    if (view.intend) params.set("intend", view.intend);
    for (const key of SPATIAL_FILTER_KEYS) if (view[key]) params.set(key, view[key]);
    for (const key of BOUNDARY_KEYS) if (view[key]) params.set(key, view[key]);
    for (const key of ["minPrice", "maxPrice"] as const) {
      const value = view[key];
      if (value !== undefined && Number.isFinite(value) && value >= 0) params.set(key, String(value));
    }
    const url = `${SPATIAL_API_URL}${ENDPOINT}?${params}`;
    data = await shared(url, async () => {
      // The request budget is per browser (taken by `shared` before this runs, and given up with
      // the search if every view that wanted it has moved on: performance audit PERF-12). On the
      // server it would be one budget shared by every visitor, with an unbounded wait, so the server
      // skips it and fails fast instead.
      if (isServer) {
        if (isBackingOff()) throw busy("Too many map searches right now. Please wait a moment and try again.");
        if (serverInFlight >= SERVER_MAX_IN_FLIGHT) throw busy("The map is busy right now. Please try again in a moment.");
      }
      if (isServer) serverInFlight++;
      try {
        // No credentials: the service doesn't allow them cross-origin. The timeout covers the body too.
        const response = await fetch(url, { method: "GET", signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
        if (response.status === 429) {
          backOff((Number(response.headers.get("Retry-After")) || 30) * 1000);
          throw new Error("Too many map searches right now. Please wait a moment and try again.");
        }
        if (response.status === 410) throw new Error("The map data was updated. Exit the focused area and try again.");
        if (!response.ok) throw new Error(`Couldn't load map listings (HTTP ${response.status}). Please try again.`);
        const body = (await response.json()) as { success?: boolean; message?: string; data?: SearchData };
        if (body.success === false) throw new Error(body.message || "The map search failed.");
        if (!body.data || !Array.isArray(body.data.items)) throw new Error("The map service returned an unexpected response.");
        writeCache(scope, fetchBbox, body.data);
        return body.data;
      } catch (error) {
        if (error instanceof DOMException && error.name === "TimeoutError") throw new Error("The map service took too long to respond. Please try again.");
        throw error;
      } finally {
        if (isServer) serverInFlight--;
      }
    }, { signal, budget: !isServer });
  }
  if (signal?.aborted) throw signal.reason;
  const [w, s, e, n] = view.bbox;
  const items = data.items.filter((i) => i.lng >= w && i.lng <= e && i.lat >= s && i.lat <= n);
  return {
    items,
    count: data.count ?? items.reduce((sum, i) => sum + (i.type === "listing" ? 1 : i.count), 0),
    capped: (data.count ?? 0) >= MAP_LIMIT,
  };
}

/** A listing id the detail page can open (a backend _id); the service's short listing_id can't be. */
export const openableListingId = (id: string | undefined) => (id && BACKEND_ID_PATTERN.test(id) ? id : undefined);

/** A marker's price, which the service passes through unconverted (number or text). */
export function itemPrice(price: unknown): number | undefined {
  const n = typeof price === "number" ? price : typeof price === "string" ? Number(price.replace(/[^\d.]/g, "")) : NaN;
  return Number.isFinite(n) && n > 0 ? n : undefined;
}
