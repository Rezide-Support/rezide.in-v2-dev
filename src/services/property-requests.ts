import { BACKEND_ID_PATTERN } from "@/lib/ids";
import { api } from "@/lib/api/client";
import { serializePropertyCriteria } from "@/features/search/criteria";
import type { MapArea } from "@/features/search/match";
import type { Paginated, Property, PropertySearchCriteria } from "@/types/models";
import type { PropertyDetail, PropertyGroupBy, PropertyGroups } from "./catalog";
import type { BoundaryFilter } from "./map-search";

/*
 * How pages ask for listings. In the browser each goes through this app's own routes. On the server
 * it loads ./properties, which calls the backend. That import sits inside the server check, written
 * out in full each time, so the build leaves the server's code out of the browser's JavaScript
 * (performance audit PERF-95). Don't import ./properties at the top of this file, except for types.
 */

const toParams = (sp: URLSearchParams) => {
  const out: Record<string, string | string[]> = {};
  for (const key of new Set(sp.keys())) {
    const values = sp.getAll(key);
    out[key] = values.length > 1 ? values : values[0];
  }
  return out;
};

/** Listing detail: on the server it calls the backend; in the browser it goes through /api/properties/{id}. */
export async function fetchProperty(id: string): Promise<PropertyDetail> {
  if (typeof window === "undefined") return (await import("./properties")).getListingDetail(id);
  const { data } = await api.get<PropertyDetail>(`/api/properties/${encodeURIComponent(id)}`, { baseURL: "" });
  return data;
}

/** Listing query string without paging, sorting or view (they don't change counts or groups). */
const filterParams = (criteria: PropertySearchCriteria) =>
  toParams(serializePropertyCriteria({ ...criteria, view: "list", sort: "latest", page: 1, perPage: 9 }));

/** Result count for the sale filter drawer, using the backend's dedicated count endpoint. */
export async function fetchPropertyCount(criteria: PropertySearchCriteria, signal?: AbortSignal): Promise<number> {
  if (typeof window === "undefined") return (await import("./properties")).countPropertyListings(criteria);
  const { data } = await api.get<{ total: number }>("/api/properties/count", {
    baseURL: "",
    params: filterParams(criteria),
    signal,
  });
  return data.total;
}

/** Location / Projects views: computed on the server; the browser asks /api/properties/groups. */
export async function fetchPropertyGroups(criteria: PropertySearchCriteria, groupBy: PropertyGroupBy): Promise<PropertyGroups> {
  if (typeof window === "undefined") return (await import("./properties")).listingGroups(criteria, groupBy);
  const { data } = await api.get<PropertyGroups>("/api/properties/groups", {
    baseURL: "",
    params: { ...filterParams(criteria), groupBy },
  });
  return data;
}

/** Listing search, optionally within part of the map: on the server it calls the backend; in the browser it goes through /api/properties. */
export async function fetchProperties(criteria: PropertySearchCriteria, area?: MapArea, focus?: string, mapZoom?: number, boundary: BoundaryFilter = {}, signal?: AbortSignal): Promise<Paginated<Property>> {
  // `signal` cancels the browser's request only: on the server visitors share these loads.
  if (typeof window === "undefined") {
    const server = await import("./properties");
    return area ? server.searchListingsInArea(criteria, area, focus, mapZoom, boundary) : server.searchListings(criteria);
  }
  const { data } = await api.get<Paginated<Property>>("/api/properties", {
    // This app's own route, not the backend: no base URL.
    baseURL: "",
    params: { ...toParams(serializePropertyCriteria({ ...criteria, view: "list" })), bbox: area?.join(","), focus, mapZoom, ...(area ? boundary : {}) },
    signal,
  });
  return data;
}

/** Listings per request to /api/properties/by-ids (the route accepts up to three). */
const BY_IDS_CHUNK = 3;

/**
 * Several listings' card data in one batched read per three (POST /api/properties/by-ids →
 * POST /Inventory/listing/ids), for places that show only a name, photo and price.
 */
export async function fetchPropertiesByIds(ids: string[]): Promise<Property[]> {
  const wanted = [...new Set(ids.filter((id) => BACKEND_ID_PATTERN.test(id)))];
  if (wanted.length === 0) return [];
  const chunks = Array.from({ length: Math.ceil(wanted.length / BY_IDS_CHUNK) }, (_, i) => wanted.slice(i * BY_IDS_CHUNK, (i + 1) * BY_IDS_CHUNK));
  const pages = await Promise.all(chunks.map(async (listingIds) => {
    if (typeof window === "undefined") return (await import("./properties")).getPropertyCardsByIds(listingIds);
    const { data } = await api.post<{ items?: Property[] }>("/api/properties/by-ids", { listingIds }, { baseURL: "" });
    return data.items ?? [];
  }));
  return pages.flat();
}
