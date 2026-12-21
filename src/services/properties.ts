import { serviceCountListings, serviceListingDetail, serviceSearchListings, serviceSimilarListings, usesFrontendService } from "./frontend-service";
import { itemPrice, mapFiltersFor, searchMap, type BoundaryFilter, type ListingItem } from "./map-search";
import { BACKEND_ID_PATTERN } from "@/lib/ids";
import { uniqueGalleryPhotos } from "@/lib/listing-media";
import { cache } from "react";
import { sharedCache } from "@/lib/shared-cache";
import { ApiError, api } from "@/lib/api/client";
import { serializePropertyCriteria, type PropertyArrayFilter } from "@/features/search/criteria";
import { groupProperties, paginate, sortProperties, propertyFacets, searchProperties, type MapArea } from "@/features/search/match";
import {
  BATHROOM_OPTIONS,
  BHK_OPTIONS,
  FACING_OPTIONS,
  FURNISHING_OPTIONS,
  MEDIA_OPTIONS,
  PARKING_OPTIONS,
  UNIT_TYPES,
} from "@/lib/constants";
import {
  SALE_AGE_OPTIONS,
  SALE_AVAILABILITY_OPTIONS,
  SALE_BHK_OPTIONS,
  SALE_BALCONY_OPTIONS,
  SALE_BATHROOM_OPTIONS,
  SALE_BUILDING_TYPES,
  SALE_EXIT_DIRECTIONS,
  SALE_FLOOR_OPTIONS,
  SALE_FURNISHING_OPTIONS,
  SALE_PARKING_OPTIONS,
  SALE_PREFERRED_APARTMENT_OPTIONS,
  SALE_PROPERTY_TYPES,
  SALE_TIME_OPTIONS,
  RENT_AVAILABILITY_OPTIONS,
  RENT_BHK_OPTIONS,
  RENT_TIME_OPTIONS,
} from "@/features/search/sale-filter-options";
import type { Paginated, Property, PropertySearchCriteria, PropertyCategory } from "@/types/models";
import type { PropertyDetail, PropertyFacets, PropertyGroupBy, PropertyGroups } from "./catalog";
import { listingIndex } from "./listing-index";
import { queryTerms } from "@/features/search/query-terms";
import { findListingProject, getProjectsByIds, LISTING_EXTRAS_TTL_MS, listingExtras } from "./projects";
import { mapLimited } from "@/lib/arrays";
import { findRealtor } from "./realtors";
import { toRealtor, type BackendPerson } from "./realtor-mapper";
import {
  toListingFilters,
  toProperty,
  toPropertyPage,
  type BackendListing,
  type BackendListingPage,
} from "./property-mapper";

/*
 * Property listings from the Rezide backend. As on rezide.in, the browser never
 * calls the listing endpoints itself: it asks this app's server
 * (src/app/api/properties), which calls the backend and maps the result, so a
 * withheld price never reaches the browser. Contract: docs/API.md → Properties.
 */

const isServer = typeof window === "undefined";
const emptyPage = (c: PropertySearchCriteria): Paginated<Property> => ({
  items: [],
  total: 0,
  page: c.page,
  perPage: c.perPage,
  pageCount: 1,
});

/**
 * Listing searches and counts, shared by every visitor for a minute (the browser already treats
 * them as fresh for that long). The server sends no session to the backend, so an answer is the
 * same for everyone: the same filters asked by many visitors reach the backend once a minute,
 * not once per visitor. Failures aren't kept. The result is shared: callers must not change it.
 */
const SEARCH_TTL_MS = 60_000;
const listingSearches = sharedCache("listingSearches.v1", 500);

/** Forgets shared searches and counts (tests). */
export const clearListingSearchCache = () => listingSearches.clear();

/**
 * Whether a listing search or count goes to the frontend service. It takes a single search term
 * (`q` must be one string), so a search with several terms goes to the Rezide backend, which
 * matches any of them (project_names_localities).
 */
const listingsViaService = (criteria: PropertySearchCriteria) => usesFrontendService("listings") && queryTerms(criteria.q).length <= 1;

/** Server only: one page of listings from the backend, in the UI's shape. */
export function searchListings(criteria: PropertySearchCriteria): Promise<Paginated<Property>> {
  return listingSearches.get(`search|${JSON.stringify(criteria)}`, SEARCH_TTL_MS, () => loadSearchListings(criteria));
}

async function loadSearchListings(criteria: PropertySearchCriteria): Promise<Paginated<Property>> {
  const viaService = listingsViaService(criteria);
  // The backend sorts area as text ("998" before "5432"): sort the city's listings here instead.
  // (The frontend service sorts area as a number itself.)
  if (!viaService && (criteria.sort === "area-asc" || criteria.sort === "area-desc")) return searchProperties(await indexFor(criteria), criteria);
  // The backend's project_id filter misses listings, so projects are searched by name.
  const projectNames = criteria.projects.length ? (await getProjectsByIds(criteria.projects, criteria.city)).items.map((p) => p.name) : [];
  if (criteria.projects.length && projectNames.length === 0) return emptyPage(criteria);
  if (viaService) return serviceSearchListings(criteria, projectNames);
  const { data } = await api.post<BackendListingPage>("/inventory/Listing/mobile/all", toListingFilters(criteria, projectNames));
  return toPropertyPage(data, criteria);
}

/** Server only: the Rezide filter-count endpoint used by the sale filter drawer. */
export function countPropertyListings(criteria: PropertySearchCriteria, projectNames: string[] = []): Promise<number> {
  return listingSearches.get(`count|${JSON.stringify([criteria, projectNames])}`, SEARCH_TTL_MS, () => loadListingCount(criteria, projectNames));
}

async function loadListingCount(criteria: PropertySearchCriteria, projectNames: string[]): Promise<number> {
  if (listingsViaService(criteria)) return serviceCountListings(criteria, projectNames);
  const filters = {
    ...toListingFilters({ ...criteria, page: 1, perPage: 9 }, projectNames),
    sortBy: undefined,
  };
  const { data } = await api.post<{ result_sale?: number | string; result_rent?: number | string }>(
    "/inventory/Listing/mobile/filter/count",
    filters,
  );
  const total = Number(criteria.intent === "rent" ? data.result_rent : data.result_sale);
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new ApiError("The listings service returned an invalid result count.", 502);
  }
  return total;
}

const toParams = (sp: URLSearchParams) => {
  const out: Record<string, string | string[]> = {};
  for (const key of new Set(sp.keys())) {
    const values = sp.getAll(key);
    out[key] = values.length > 1 ? values : values[0];
  }
  return out;
};

/** Candidate limit for other units in this project. */
const SIMILAR_COUNT = 10;
/** Combined-unit lookups in flight at once for one listing (FE-18). */
const UNIT_LOOKUP_CONCURRENCY = 3;

/**
 * Server only: one listing for the detail page, with similar listings (same
 * BHK, purpose and project). A missing listing rejects with the backend's 404.
 */
export const getListingDetail = cache(async (id: string): Promise<PropertyDetail> => {
  if (!BACKEND_ID_PATTERN.test(id)) throw new ApiError("This listing does not exist.", 404);
  if (usesFrontendService("listing-detail")) return serviceListingPage(id);
  const { data } = await api.get<BackendListing>(`/inventory/Listing/${encodeURIComponent(id)}`);
  if (!data || typeof data !== "object" || !data._id) throw new ApiError("Couldn't load this listing.", 502);
  const property = toProperty(data);
  const bhkIdOf = (listing: BackendListing) => typeof listing.listing_details?.bhk === "object"
    ? listing.listing_details.bhk?._id
    : listing.listing_details?.bhk;
  const bhkId = bhkIdOf(data);
  const unit = data.listing_details?.unit_no;
  const combined = unit && typeof unit === "object" && Array.isArray(unit.combineWith) ? unit.combineWith.slice(0, 10) : [];
  const purpose = property.intent === "rent" ? "rent" : "sale";
  // The listing above is read on every view (the backend counts views). Its extras below are shared
  // by every visitor for a few minutes; a failure isn't kept (FE-18).
  const [nearby, realtor, { project, projectStock }] = await Promise.all([
    !property.projectHidden && property.projectId && bhkId
      ? listingExtras.get(`similar|${property.projectName ?? ""}|${bhkId}|${purpose}`, LISTING_EXTRAS_TTL_MS, () =>
          api.post<BackendListingPage>("/inventory/Listing/mobile/all", {
            bhk: bhkId,
            page: 1, pageSize: SIMILAR_COUNT, property_purpose: purpose,
            // The existing backend supports searching project names; still verify IDs below.
            ...(property.projectName ? { project_names_localities: [property.projectName] } : {}),
          }).then(response => (Array.isArray(response.data?.data) ? response.data.data : [])
            .filter(item => item)
            .map(item => ({ bhk: bhkIdOf(item), property: toProperty(item) }))),
        ).catch(() => null)
      : Promise.resolve(null),
    listingExtras
      .get(`broker|${property.realtorId}|${property.realtorFirm}`, LISTING_EXTRAS_TTL_MS, () => listingBroker(property.realtorId, property.realtorFirm))
      .catch(() => findRealtor(property.realtorId)),
    property.projectHidden ? Promise.resolve({ project: null, projectStock: undefined }) : findListingProject(property.projectId, property.city),
  ]);
  // Combined units' configurations: a few at a time (they used to go all at once), each shared.
  const combinedProperties = await mapLimited(combined, UNIT_LOOKUP_CONCURRENCY, async number => {
    if (!unit || typeof unit !== "object" || !unit.project_id || !unit.tower_name) return null;
    try {
      const configId = await listingExtras.get(`unit|${unit.project_id}|${unit.tower_name}|${number}`, LISTING_EXTRAS_TTL_MS, () =>
        api.post<{ data?: { config_id?: string } }>("/Inventory/unit/specific", { project_id: unit.project_id, tower_name: unit.tower_name, unit_number: String(number) })
          .then(response => response.data?.data?.config_id ?? null));
      if (!configId) return null;
      return {
        configId,
        property: toProperty({ ...data, listing_details: { ...data.listing_details, unit_no: { ...unit, config_id: configId } } }),
      };
    } catch { return null; }
  });
  const configurations = (() => {
    const projectConfigurations = Array.isArray(data.listing_details?.project?.configuration)
      ? data.listing_details.project.configuration
      : [];
    const currentConfigId = unit && typeof unit === "object" ? unit.config_id : undefined;
    const options: { id: string; name: string; property: Property }[] = [];
    if (currentConfigId) {
      const config = projectConfigurations.find(item => item._id === currentConfigId);
      const name = config?.config_name?.trim();
      if (name) options.push({ id: currentConfigId, name, property });
    }
    combined.forEach((number, index) => {
      const combinedProperty = combinedProperties[index]?.property;
      if (!combinedProperty) return;
      const configId = combinedProperties[index]?.configId;
      if (!configId) return;
      const config = projectConfigurations.find(item => item._id === configId);
      const name = config?.config_name?.trim();
      if (name && !options.some(option => option.id === configId)) {
        options.push({ id: configId, name, property: combinedProperty });
      }
    });
    return options;
  })();
  const seen = new Set<string>([property.id]);
  const similar = (nearby ?? [])
    .filter(item => item.bhk === bhkId)
    .map(item => item.property)
    .filter(item => {
      if (!item.id || seen.has(item.id) || item.projectId !== property.projectId || item.intent !== property.intent) return false;
      seen.add(item.id);
      return true;
    })
    .slice(0, SIMILAR_COUNT);
  const planPhotos = uniqueGalleryPhotos([...(property.planPhotos ?? []), ...combinedProperties.flatMap(p => p?.property.planPhotos ?? [])]);
  return { property: { ...property,
    realtorFirmId: realtor?.firmId || property.realtorFirmId,
    contactPersonId: realtor?.id,
    rooms: [...(property.rooms ?? []), ...combinedProperties.flatMap((p, index) => (p?.property.rooms ?? []).map(room => ({ ...room, name: `Unit ${combined[index]} · ${room.name}` })))],
    planImages: planPhotos.map(photo => photo.url),
    planPhotos,
  }, realtor, similar, project, projectStock, configurations };
});

/**
 * The listing page from the frontend service: the listing (hide flags applied by the service),
 * then the same extras as before (similar units, broker, project). Combined units' configurations
 * aren't in the service's answer, so those listings show their own unit only.
 */
async function serviceListingPage(id: string): Promise<PropertyDetail> {
  const property = await serviceListingDetail(id);
  const [similar, realtor, { project, projectStock }] = await Promise.all([
    property.projectHidden ? Promise.resolve([]) : listingExtras
      .get(`service-similar|${property.projectId ?? ""}|${property.bhkLabel ?? ""}|${property.intent}`, LISTING_EXTRAS_TTL_MS, () => serviceSimilarListings(property, SIMILAR_COUNT + 1))
      .then((items) => items.filter((item) => item.id !== property.id).slice(0, SIMILAR_COUNT))
      .catch(() => []),
    listingExtras
      .get(`broker|${property.realtorId}|${property.realtorFirm}`, LISTING_EXTRAS_TTL_MS, () => listingBroker(property.realtorId, property.realtorFirm))
      .catch(() => findRealtor(property.realtorId)),
    property.projectHidden ? Promise.resolve({ project: null, projectStock: undefined }) : findListingProject(property.projectId, property.city),
  ]);
  const planPhotos = uniqueGalleryPhotos(property.planPhotos ?? []);
  return {
    property: { ...property, realtorFirmId: realtor?.firmId || property.realtorFirmId, contactPersonId: realtor?.id, rooms: property.rooms ?? [], planImages: planPhotos.map((photo) => photo.url), planPhotos },
    realtor,
    similar,
    project,
    projectStock,
    configurations: [],
  };
}

/** The listing's broker response is consumed directly; only public person fields leave the server. */
async function listingBroker(id: string, firmName: string) {
  if (!BACKEND_ID_PATTERN.test(id)) return null;
  const { data } = await api.get<{ firm_id?: string; agent?: BackendPerson; manager?: BackendPerson }>(`/brokers/get-broker/${encodeURIComponent(id)}`);
  const person = data?.agent?._id ? data.agent : data?.manager;
  if (!person?._id) return findRealtor(id);
  return toRealtor(person, { _id: data.firm_id, general_information: { firm_name: firmName }, managers: [person] });
}

/** Listing detail: on the server it calls the backend; in the browser it goes through /api/properties/{id}. */
export async function fetchProperty(id: string): Promise<PropertyDetail> {
  if (isServer) return getListingDetail(id);
  const { data } = await api.get<PropertyDetail>(`/api/properties/${encodeURIComponent(id)}`, { baseURL: "" });
  return data;
}

/** Listings the counts, groups and map list are computed from. */
const indexFor = (c: PropertySearchCriteria) => listingIndex(c.city, c.intent, c.category);

/** One kind of result (filter counts, groups…), kept per listings array. */
type SnapshotResults = WeakMap<Property[], Map<string, unknown>>;
/**
 * Results worked out from the city listing index, kept per listings array (performance audit PERF-01,
 * PERF-02). The index hands out the same array until it reloads, and a reload is a new array, so a
 * result is never served for listings other than the ones it came from. Weakly held: a replaced
 * array and its results are freed together. On globalThis, as the index is, so every route bundle in
 * the process shares them.
 */
const SNAPSHOT_KEY = Symbol.for("rezide.listingSnapshotResults.v1");
const snapshotStore = globalThis as typeof globalThis & { [SNAPSHOT_KEY]?: Map<string, SnapshotResults> };
const snapshotResults = (snapshotStore[SNAPSHOT_KEY] ??= new Map<string, SnapshotResults>());

/**
 * `compute()`'s result for these listings and `key`, worked out once and reused while `listings` is
 * the index's array. At most `max` keys per kind and array, least recently used evicted first.
 * Callers must not change what it returns: the next caller gets the same object.
 */
function fromSnapshot<T>(kind: string, listings: Property[], key: string, max: number, compute: () => T): T {
  let byListings = snapshotResults.get(kind);
  if (!byListings) snapshotResults.set(kind, (byListings = new WeakMap()));
  let results = byListings.get(listings);
  if (!results) byListings.set(listings, (results = new Map()));
  if (results.has(key)) {
    const hit = results.get(key) as T;
    // Least recently used order: a read moves the entry to the end.
    results.delete(key);
    results.set(key, hit);
    return hit;
  }
  const value = compute();
  results.set(key, value);
  if (results.size > max) results.delete(results.keys().next().value as string);
  return value;
}

/** Results of one kind kept per index snapshot (filter counts, groups, map-area pages). */
const MAX_RESULTS_PER_INDEX = 200;

/** Server only: one page of the listings in part of the map. The backend can't search by area. */
export async function searchListingsInArea(criteria: PropertySearchCriteria, area: MapArea, focus?: string, mapZoom?: number, boundary: BoundaryFilter = {}): Promise<Paginated<Property>> {
  if (!focus && mapZoom === undefined && !boundary.cityBoundary && !boundary.polygon) {
    // A scan of the whole city index: reused for the same area and filters (performance audit PERF-02).
    const listings = await indexFor(criteria);
    return fromSnapshot("areaSearch", listings, JSON.stringify([criteria, area]), MAX_RESULTS_PER_INDEX, () => searchProperties(listings, criteria, area));
  }
  // Use the same backend filters (and the same city boundary or drawn area) for visible pins and selected cluster members.
  const members = await searchMap({ bbox: area, zoom: focus ? 18 : mapZoom ?? 18, focus, ...mapFiltersFor(criteria), ...boundary });
  const rows: ListingItem[] = members.items.flatMap(item => item.type === "listing" ? [item] : item.type === "cluster" && !focus ? [] : (item.listings ?? []).map(listing => ({ ...listing, type: "listing" as const, lat: listing.lat ?? item.lat, lng: listing.lng ?? item.lng })));
  const categoryFor = (type?: string): PropertyCategory => ({ home: "homes", office: "offices", retail: "retail", industrial: "industrial", land: "land" } as Record<string, PropertyCategory>)[type ?? ""] ?? criteria.category;
  // The map service is already filtered to this category and purpose, so one city index is enough
  // (it used to load every category × buy and rent: up to 10 full-city downloads, incident review FE-3).
  // A pin of another kind still shows, as a summary card without photos.
  const inventory = rows.length ? await indexFor(criteria).catch(() => []) : [];
  // Built once per index snapshot rather than on every map move (performance audit PERF-02).
  const records = fromSnapshot("recordsById", inventory, "", 1, () => new Map(inventory.flatMap(property => [[property.id, property] as const, ...(property.listingCode ? [[property.listingCode, property] as const] : [])])));
  const unique = new Map<string, Property>();
  for (const row of rows) {
    const key = row.listingId ?? row.title + ":" + row.lat + ":" + row.lng;
    if (unique.has(key)) continue;
    const full = row.listingId ? records.get(row.listingId) : undefined;
    const price = itemPrice(row.price);
    unique.set(key, full ?? { ...toProperty({}), id: key, listingCode: row.listingId, mapSummary: true, title: row.title, category: categoryFor(row.listingType), intent: criteria.intent, city: row.city || criteria.city, locality: row.locality || "", locationLabel: row.address || "", coords: [row.lat, row.lng], price: price ?? 0, priceHidden: !price, images: [], unitType: "", bhk: row.bedrooms, areaSqft: row.area ?? 0 });
  }
  return paginate(sortProperties([...unique.values()], criteria.sort), criteria.page, criteria.perPage);
}

/**
 * Server only: disjunctive filter counts, from the cached city listing index.
 */
export async function listingFacets(criteria: PropertySearchCriteria): Promise<PropertyFacets> {
  const saleHomes = criteria.intent === "buy" && criteria.category === "homes";
  const rentHomes = criteria.intent === "rent" && criteria.category === "homes";
  const homeDirectory = saleHomes || rentHomes;
  const options: Partial<Record<PropertyArrayFilter, string[]>> = {
    unitTypes: homeDirectory ? SALE_PROPERTY_TYPES.map(({ value }) => value) : UNIT_TYPES[criteria.category],
    bhk: rentHomes ? RENT_BHK_OPTIONS : saleHomes ? SALE_BHK_OPTIONS : BHK_OPTIONS,
    furnishing: homeDirectory ? SALE_FURNISHING_OPTIONS.map(({ value }) => value) : FURNISHING_OPTIONS,
    bathrooms: homeDirectory ? SALE_BATHROOM_OPTIONS : BATHROOM_OPTIONS,
    parking: homeDirectory ? SALE_PARKING_OPTIONS : PARKING_OPTIONS,
    media: MEDIA_OPTIONS,
    facing: homeDirectory ? SALE_EXIT_DIRECTIONS.map(({ value }) => value) : FACING_OPTIONS,
    availability: saleHomes
      ? SALE_AVAILABILITY_OPTIONS.map(({ value }) => value)
      : rentHomes ? RENT_AVAILABILITY_OPTIONS.map(({ value }) => value) : [],
    buildingTypes: homeDirectory ? SALE_BUILDING_TYPES : [],
    balconies: homeDirectory ? SALE_BALCONY_OPTIONS : [],
    buildingAges: homeDirectory ? SALE_AGE_OPTIONS.map(({ value }) => value) : [],
    preferredApartment: homeDirectory ? SALE_PREFERRED_APARTMENT_OPTIONS : [],
    floorRanges: homeDirectory ? SALE_FLOOR_OPTIONS.map(({ value }) => value) : [],
    timeOnRezide: saleHomes
      ? SALE_TIME_OPTIONS
      : rentHomes ? RENT_TIME_OPTIONS.map(({ value }) => value) : [],
  };
  // Counted from the cached city listing index for every category. Homes used to add one backend
  // count request per filter option (~134 per call, API inspection P-46 / FO-P-01): no page reads
  // these homes counts, but the public route let any client or crawler trigger that fan-out.
  const listings = await indexFor(criteria);
  // The count scans every listing once per option value, synchronously: reuse it while the
  // listings it was counted from are still the ones in the index (performance audit PERF-01).
  return fromSnapshot("facets", listings, JSON.stringify(criteria), MAX_RESULTS_PER_INDEX, () => propertyFacets(listings, criteria, options));
}

/** Server only: matching listings summarised per locality or per project (the Location / Projects views). */
export async function listingGroups(criteria: PropertySearchCriteria, groupBy: PropertyGroupBy): Promise<PropertyGroups> {
  const listings = await indexFor(criteria);
  // Filters and sorts the whole city index: reused for the same filters (performance audit PERF-02).
  const groups = fromSnapshot("groups", listings, JSON.stringify([criteria, groupBy]), MAX_RESULTS_PER_INDEX, () => groupProperties(listings, criteria, groupBy));
  return { groupBy, groups };
}

/** Listing query string without paging, sorting or view (they don't change counts or groups). */
const filterParams = (criteria: PropertySearchCriteria) =>
  toParams(serializePropertyCriteria({ ...criteria, view: "list", sort: "latest", page: 1, perPage: 9 }));

/** Filter-drawer counts: computed on the server; the browser asks /api/properties/facets. */
export async function fetchPropertyFacets(criteria: PropertySearchCriteria): Promise<PropertyFacets> {
  if (isServer) return listingFacets(criteria);
  const { data } = await api.get<PropertyFacets>("/api/properties/facets", { baseURL: "", params: filterParams(criteria) });
  return data;
}

/** Result count for the sale filter drawer, using the backend's dedicated count endpoint. */
export async function fetchPropertyCount(criteria: PropertySearchCriteria): Promise<number> {
  if (isServer) return countPropertyListings(criteria);
  const { data } = await api.get<{ total: number }>("/api/properties/count", {
    baseURL: "",
    params: filterParams(criteria),
  });
  return data.total;
}

/** Location / Projects views: computed on the server; the browser asks /api/properties/groups. */
export async function fetchPropertyGroups(criteria: PropertySearchCriteria, groupBy: PropertyGroupBy): Promise<PropertyGroups> {
  if (isServer) return listingGroups(criteria, groupBy);
  const { data } = await api.get<PropertyGroups>("/api/properties/groups", {
    baseURL: "",
    params: { ...filterParams(criteria), groupBy },
  });
  return data;
}

/** Listing search, optionally within part of the map: on the server it calls the backend; in the browser it goes through /api/properties. */
export async function fetchProperties(criteria: PropertySearchCriteria, area?: MapArea, focus?: string, mapZoom?: number, boundary: BoundaryFilter = {}): Promise<Paginated<Property>> {
  if (isServer) return area ? searchListingsInArea(criteria, area, focus, mapZoom, boundary) : searchListings(criteria);
  const { data } = await api.get<Paginated<Property>>("/api/properties", {
    // This app's own route, not the backend: no base URL.
    baseURL: "",
    params: { ...toParams(serializePropertyCriteria({ ...criteria, view: "list" })), bbox: area?.join(","), focus, mapZoom, ...(area ? boundary : {}) },
  });
  return data;
}

/** Listings per request to /api/properties/by-ids (the route accepts up to three). */
const BY_IDS_CHUNK = 3;

/** Resolve card data without loading the broker, similar listings, or other page details. */
export async function getPropertyCardsByIds(listingIds: string[]): Promise<Property[]> {
  const { data } = await api.post<BackendListingPage>("/Inventory/listing/ids", { listingIds })
    .catch(() => ({ data: undefined }));
  const records = new Map(
    (Array.isArray(data?.data) ? data.data : [])
      .flatMap((row) => row?._id && listingIds.includes(row._id) ? [[row._id, row] as const] : []),
  );

  const missing = listingIds.filter((id) => !records.has(id));
  const fallback = await Promise.allSettled(missing.map(async (id) => {
    const { data: listing } = await api.get<BackendListing>(`/inventory/Listing/${encodeURIComponent(id)}`);
    if (listing?._id === id) records.set(id, listing);
  }));
  if (!records.size) {
    const failure = fallback.find((result) =>
      result.status === "rejected" && !(result.reason instanceof ApiError && result.reason.status === 404),
    );
    if (failure?.status === "rejected") throw failure.reason;
  }
  return listingIds.flatMap((id) => {
    const listing = records.get(id);
    return listing ? [toProperty(listing)] : [];
  });
}

/**
 * Several listings' card data in one batched read per three (POST /api/properties/by-ids →
 * POST /Inventory/listing/ids), for places that show only a name, photo and price.
 */
export async function fetchPropertiesByIds(ids: string[]): Promise<Property[]> {
  const wanted = [...new Set(ids.filter((id) => BACKEND_ID_PATTERN.test(id)))];
  if (wanted.length === 0) return [];
  const chunks = Array.from({ length: Math.ceil(wanted.length / BY_IDS_CHUNK) }, (_, i) => wanted.slice(i * BY_IDS_CHUNK, (i + 1) * BY_IDS_CHUNK));
  const pages = await Promise.all(chunks.map(async (listingIds) => {
    if (isServer) return getPropertyCardsByIds(listingIds);
    const { data } = await api.post<{ items?: Property[] }>("/api/properties/by-ids", { listingIds }, { baseURL: "" });
    return data.items ?? [];
  }));
  return pages.flat();
}
