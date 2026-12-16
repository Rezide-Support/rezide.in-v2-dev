import axios from "axios";
import { ApiError } from "@/lib/api/client";
import { uploadUrl } from "@/lib/api/origins";
import { capPageSizeIn } from "@/lib/api/page-size";
import type { Intent, Paginated, Project, ProjectConfiguration, ProjectSearchCriteria, Property, PropertySearchCriteria } from "@/types/models";
import { toBackendCity } from "./locations";
import { toProject, withProjectDetail, type BackendProjectDetail, type BackendProjectRow, type ProjectCityOf } from "./project-mapper";
import { cdnImage, toListingFilters, toProperty, type BackendListing } from "./property-mapper";

/*
 * The rezide-frontend-service read API (projects and listings search and detail, developer records),
 * used in place of the Rezide backend's endpoints when FRONTEND_SERVICE_URL is set. Its answers
 * are turned back into the backend's row shapes and run through this app's own mappers
 * (toProject, toProperty, withProjectDetail), so every card and page renders as before.
 *
 *   FRONTEND_SERVICE_URL=http://rezide-frontend-service:3075   (host only; paths carry the /v2/customers prefix)
 *   FRONTEND_SERVICE_ROUTES=projects,project-detail,listings,listing-detail,developer-detail   (default: all five)
 *
 * Server side only in effect: FRONTEND_SERVICE_URL isn't a NEXT_PUBLIC_ variable, so in the
 * browser it is unset and every switch reads "off" (this module is reachable from shared modules
 * such as ./properties, so it can't import "server-only").
 *
 * Contract: rezide-frontend-service/docs/API.md.
 */

export type FrontendServiceRoute = "projects" | "project-detail" | "listings" | "listing-detail" | "developer-detail";
const ALL_ROUTES: FrontendServiceRoute[] = ["projects", "project-detail", "listings", "listing-detail", "developer-detail"];

const baseUrl = () => process.env.FRONTEND_SERVICE_URL?.trim().replace(/\/+$/, "") || "";

/** Whether this kind of read goes to the frontend service (read per call, so tests can switch it). */
export function usesFrontendService(route: FrontendServiceRoute): boolean {
  if (!baseUrl()) return false;
  const routes = process.env.FRONTEND_SERVICE_ROUTES?.trim();
  if (!routes) return true;
  const chosen = routes.split(",").map((r) => r.trim()).filter(Boolean);
  return chosen.includes(route) || (chosen.length === 0 && ALL_ROUTES.includes(route));
}

export const frontendService = axios.create({
  timeout: 10_000,
  headers: { Accept: "application/json" },
  // Repeated keys for lists (bhk=2+BHK&bhk=3+BHK), as the service reads them.
  paramsSerializer: { indexes: null },
});
frontendService.interceptors.request.use((config) => ({ ...config, baseURL: baseUrl() }));
frontendService.interceptors.response.use(undefined, (error: unknown) => {
  const status = axios.isAxiosError(error) ? error.response?.status : undefined;
  // No answer at all (not running, wrong address, timeout): say so in the server log, as callers only see a 502.
  if (axios.isAxiosError(error) && !error.response && error.code !== "ERR_CANCELED") console.error(`The frontend service didn't answer at ${baseUrl()} (${error.code ?? error.message}). Is it running, and is FRONTEND_SERVICE_URL right?`);
  const message = (axios.isAxiosError(error) && (error.response?.data as { error?: { message?: string } } | undefined)?.error?.message) || "Something went wrong. Please try again.";
  return Promise.reject(new ApiError(message, status === 404 ? 404 : status && status < 500 ? status : 502));
});

/** Drops empty values, so the URL carries only the filters in use. */
function params(p: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== null && v !== "" && !(Array.isArray(v) && v.length === 0)));
}

/* ---------------- Response shapes (docs/API.md) ---------------- */

type Media = { label: string | null; key: string };
type Meta = { page: number; perPage: number; total: number; pageCount: number };

export type ServiceProjectCard = {
  id: string;
  name: string;
  developerName: string;
  logo: string | null;
  city: string | null;
  locality: string | null;
  subRegion: string | null;
  region: string | null;
  coordinates: { lat: number; lng: number } | null;
  status: "uc" | "rtm" | "nl";
  statusLabel: string | null;
  possessionDate: string | null;
  configurations: string;
  area: { min: number | null; max: number | null; label: string | null };
  acres: number | null;
  plotAreaLabel: string | null;
  towers: number;
  units: number;
  amenities: { top: string[]; total: number };
  price: { saleMin: number | null; saleMax: number | null; ratePerSqft: number | null; label: string | null };
  rent: { min: number | null; max: number | null; label: string | null; rentalYield?: number | null };
  reraIds: string[];
  images: Media[];
  videoUrl: string | null;
  vrTourUrl: string | null;
  brochureKey: string | null;
  views: string[];
  projectType: string | null;
  configurationPlans: { bhk: string; areaMin: number | null; areaMax: number | null; saleMin: number | null; saleMax: number | null; rentMin: number | null; rentMax: number | null; unitPlans: string[] }[];
};

export type ServiceProjectDetail = ServiceProjectCard & {
  address: string | null;
  description: string;
  highlights: string[];
  apartmentViews: string[];
  amenityList: string[];
  completionDate: string | null;
  reras: { id: string; link: string | null; qrKey: string | null }[];
  gallery: { photos: Media[]; plans: Media[]; amenities: Media[]; sampleFlats: Media[]; videos: Media[] };
  similarProjectIds: string[];
  developer: { id: string; name: string; description: string; established: string | null; logo: string | null; headquarters: string | null; cities: string[] } | null;
};

export type ServiceListingCard = {
  id: string;
  listingCode: string | null;
  title: string;
  category: string;
  purpose: "rent" | "sale" | null;
  unitType: string | null;
  price: { amount: number | null; hidden: boolean; ratePerSqft: number | null; deposit: number | null };
  area: { value: number | null; type: string | null };
  bhk: string | null;
  bathrooms: number | null;
  balconies: number | null;
  parkings: number | null;
  furnishing: string | null;
  facing: string | null;
  images: Media[];
  photoSource: "listing" | "sample-flat" | "project" | "none";
  media: { photo: boolean; video: boolean; vrTour: boolean };
  availability: { status: string | null; availableFrom: string | null };
  location: { city: string | null; locality: string | null; localityName: string | null; label: string | null; coordinates: { lat: number; lng: number } | null };
  project: { id: string; name: string | null } | null;
  /** Also set for listings that only name their project; null when the owner hides it. */
  projectName: string | null;
  /** name, firstName and photoKey are null when the realtor's profile isn't found. */
  realtor: { brokerId: string | null; firmId: string | null; firmName: string | null; name: string | null; firstName: string | null; photoKey: string | null; since: string | null; languages: string[]; maskedPhone: string | null };
  listedAt: string | null;
  updatedAt: string | null;
};

export type ServiceListingDetail = ServiceListingCard & {
  verified: boolean;
  projectHidden: boolean;
  keyFeatures: string[];
  apartmentAmenities: string[];
  furnishingAmenities: string[];
  /** `amenities`: the listing's own amenity photos (older services don't send it). */
  gallery: { apartment: Media[]; amenities?: Media[]; exteriorDay: Media[]; exteriorNight: Media[]; plans: Media[] };
  videoKey: string | null;
  vrTourUrl: string | null;
  details: {
    buildingType: string | null;
    buildingAge: number | null;
    buildingAgeLabel: string | null;
    entryDirection: string | null;
    view: string | null;
    flooring: string | null;
    lifts: number | null;
    region: string | null;
    floor: number | null;
    floorLabel: string | null;
    totalFloors: number | null;
    unitNo: string | null;
    tower: string | null;
  };
  visit: { day: string | null; particularDay: string | null; startTime: string | null; endTime: string | null; occupancy: string | null };
  rooms: { name: string; length: number | null; breadth: number | null; area: number | null }[];
  projectInfo: {
    id: string;
    name: string | null;
    city: string | null;
    locality: string | null;
    subRegion: string | null;
    region: string | null;
    coordinates: { lat: number; lng: number } | null;
    amenities: string[];
    amenityImages: Media[];
    photos: Media[];
  } | null;
  enquiryReference: string | null;
};

const u = <T,>(v: T | null | undefined): T | undefined => (v === null ? undefined : v);
const mediaItems = (items: Media[]) => items.map((m) => ({ url: m.key, ...(m.label ? { label: m.label } : {}) }));

/* ---------------- Projects ---------------- */

/** The search's criteria as the service's query (its sort keys and budget tiers are this app's). */
export function projectSearchParams(c: ProjectSearchCriteria) {
  return params({
    city: [c.city],
    q: c.q.trim(),
    status: c.status,
    period: c.projectPeriod,
    subRegion: c.localities,
    locality: c.localityNames,
    budget: c.budget,
    possessionYear: c.years,
    possessionAfter: c.possessionAfter,
    view: c.views,
    projectType: c.projectTypes,
    unitType: c.unitTypes,
    bhk: c.bhk,
    minArea: c.areaMin,
    maxArea: c.areaMax,
    media: c.media,
    sort: c.sort,
    page: c.page,
    perPage: c.perPage,
  });
}

/** "A, B +21", or every amenity when there are three or fewer: the backend card row's summary. */
const amenitySummary = (a: ServiceProjectCard["amenities"]) => (a.total > 3 ? `${a.top.slice(0, 2).join(", ")} +${a.total - 2}` : a.top.join(", "));

/** A service card as the backend's search row (`projectcards`), which toProject reads. */
export function toProjectRow(card: ServiceProjectCard): BackendProjectRow {
  const area = card.area.label ?? (card.area.min && card.area.max ? `${card.area.min} - ${card.area.max} sqft.` : undefined);
  // A card row can hold a rate with a 0–0 price range: keep the object whenever any part is set.
  const hasSale = card.price.saleMin !== null || card.price.saleMax !== null || card.price.ratePerSqft !== null;
  return {
    _id: card.id,
    project_name: card.name,
    // The backend's rows never carried a city: cards keep showing the searched city, as before.
    developer_name: card.developerName,
    locality: u(card.locality),
    sub_region: u(card.subRegion),
    status: u(card.statusLabel),
    possession: u(card.possessionDate),
    bhk: card.configurations,
    area,
    acres: card.plotAreaLabel ?? (card.acres !== null ? String(card.acres) : undefined),
    tower_count: card.towers,
    no_of_units: card.units,
    amenities: amenitySummary(card.amenities),
    apartment_view_groups: card.views.join(","),
    rera_id: card.reraIds.join(","),
    logo: u(card.logo),
    videoId: u(card.videoUrl),
    images: mediaItems(card.images),
    ...(hasSale ? { saleRange: { minimumPriceRange: u(card.price.saleMin), maximumPriceRange: u(card.price.saleMax), avgRate: u(card.price.ratePerSqft) } } : {}),
    sale_range: card.price.label ?? "",
    rent_range: u(card.rent.label),
    ...(card.rent.min !== null || card.rent.max !== null || card.rent.rentalYield != null ? { rentRange: { minimumPriceRange: u(card.rent.min), maximumPriceRange: u(card.rent.max), rentalYield: u(card.rent.rentalYield) } } : {}),
    projectBrochureId: u(card.brochureKey),
  };
}

/** The card's Details table, as toConfigurationPlans makes it from /Inventory/project/ids rows. */
export function toConfigurationPlansFrom(card: ServiceProjectCard): ProjectConfiguration[] {
  return card.configurationPlans.map((p) => ({
    bhk: p.bhk,
    areaMin: p.areaMin ?? 0,
    areaMax: p.areaMax ?? 0,
    saleMin: u(p.saleMin),
    saleMax: u(p.saleMax),
    rentMin: u(p.rentMin),
    rentMax: u(p.rentMax),
    unitPlans: [...new Set(p.unitPlans.map(cdnImage))],
  }));
}

/** A service card as this app's Project, with the extras the search used to load separately. */
export function toServiceProject(card: ServiceProjectCard, city: string, cityOf?: ProjectCityOf): Project {
  const project = toProject(toProjectRow(card), city, card.status === "nl" ? "nl" : undefined, cityOf);
  const plans = toConfigurationPlansFrom(card);
  return {
    ...project,
    ...(card.videoUrl ? { videoUrl: card.videoUrl } : {}),
    ...(card.vrTourUrl ? { vrTourUrl: card.vrTourUrl } : {}),
    ...(plans.length ? { configurationPlans: plans } : {}),
  };
}

type ProjectPage = { data: ServiceProjectCard[]; meta: Meta };

export async function serviceProjectPage(query: Record<string, unknown>): Promise<ProjectPage> {
  const { data } = await frontendService.get<ProjectPage>("/v2/customers/projects", { params: query });
  if (!Array.isArray(data?.data) || !data.meta) throw new ApiError("The projects service returned an invalid page.", 502);
  return data;
}

export async function serviceSearchProjects(c: ProjectSearchCriteria, cityOf?: ProjectCityOf): Promise<Paginated<Project>> {
  const page = await serviceProjectPage(projectSearchParams(c));
  return {
    items: page.data.map((card) => toServiceProject(card, c.city, cityOf)),
    total: page.meta.total,
    page: c.page,
    perPage: c.perPage,
    pageCount: Math.max(1, page.meta.pageCount),
  };
}

export async function serviceCountProjects(c: ProjectSearchCriteria): Promise<number> {
  const { data } = await frontendService.get<{ total?: number }>("/v2/customers/projects", { params: { ...projectSearchParams({ ...c, page: 1 }), countOnly: true } });
  if (!Number.isSafeInteger(data?.total)) throw new ApiError("The projects service returned an invalid count.", 502);
  return data.total as number;
}

/** Specific projects (at most 50 per request, as the service allows), in the backend's order. */
export async function serviceProjectsByIds(ids: string[]): Promise<ServiceProjectCard[]> {
  const out: ServiceProjectCard[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    out.push(...(await serviceProjectPage({ ids: chunk, perPage: chunk.length })).data);
  }
  return out;
}

/** The detail record in the backend's GET /Inventory/project/:id shape, which withProjectDetail reads. */
export function toProjectDetailRecord(d: ServiceProjectDetail): BackendProjectDetail {
  const [hqCity, hqState] = (d.developer?.headquarters ?? "").split(",").map((s) => s.trim());
  const offices = d.developer
    ? [
        ...(hqCity ? [{ city: { label: hqCity }, ...(hqState ? { state: { label: hqState } } : {}) }] : []),
        ...d.developer.cities.filter((c) => c !== hqCity).map((c) => ({ city: { label: c } })),
      ]
    : [];
  return {
    project: {
      status: "completed",
      general_information: {
        ...(d.developer
          ? {
              developer_id: {
                _id: d.developer.id,
                general_information: { developer_name: d.developer.name, description: d.developer.description, ...(d.developer.established ? { estd_year: d.developer.established } : {}) },
                media: { images: d.developer.logo ? [{ label: "Developer Logo", url: d.developer.logo }] : [] },
                contact_details: { address: offices },
              },
            }
          : {}),
        projectBrochure_fileID: u(d.brochureKey),
        logo: u(d.logo),
        vr_tour_link: u(d.vrTourUrl),
        project_type: d.projectType ? { name: d.projectType } : null,
        completion_date: u(d.completionDate),
        reraIDs: d.reras.map((r) => ({ rera_id: r.id, ...(r.link ? { rera_link: r.link } : {}), ...(r.qrKey ? { rera_image: r.qrKey } : {}) })),
      },
      locality_and_address: {
        ...(d.coordinates ? { coordinates: { latitude: d.coordinates.lat, longitude: d.coordinates.lng } } : {}),
        address: { line_1: u(d.address), city: u(d.city), locality: u(d.locality), sub_region: u(d.subRegion), region: u(d.region) },
      },
      project_description: { description: d.description, highlights: d.highlights, apartment_views: d.apartmentViews },
      amenities: d.amenityList,
      media: {
        images: mediaItems([...d.gallery.photos, ...d.gallery.plans]),
        amenities: mediaItems(d.gallery.amenities),
        sample_flats: mediaItems(d.gallery.sampleFlats),
        videos: mediaItems(d.gallery.videos),
      },
      configuration: d.configurationPlans.flatMap((p) => p.unitPlans.map((plan) => ({ bhk: p.bhk, unit_plan: plan }))),
      price_range: d.configurationPlans.map((p) => ({
        name: p.bhk,
        ...(p.areaMin !== null ? { minArea_search: p.areaMin } : {}),
        ...(p.areaMax !== null ? { maxArea_search: p.areaMax } : {}),
        ...(p.saleMin !== null ? { saleMin_search: p.saleMin } : {}),
        ...(p.saleMax !== null ? { saleMax_search: p.saleMax } : {}),
        ...(p.rentMin !== null ? { rentalMin_search: p.rentMin } : {}),
        ...(p.rentMax !== null ? { rentalMax_search: p.rentMax } : {}),
      })),
      similar_projects: d.similarProjectIds.map((value) => ({ value })),
    },
  };
}

/** A live project's page from the service, as the backend's two reads made it; null when it isn't live. */
export async function serviceProjectDetail(id: string, cityOf?: ProjectCityOf): Promise<{ project: Project; similarIds: string[]; subRegion?: string; localityName?: string } | null> {
  try {
    const { data } = await frontendService.get<{ data: ServiceProjectDetail }>(`/v2/customers/projects/${encodeURIComponent(id)}`);
    const d = data?.data;
    if (!d?.id) throw new ApiError("The projects service returned an invalid project.", 502);
    const base = toServiceProject(d, "", cityOf);
    return { project: withProjectDetail(base, toProjectDetailRecord(d)), similarIds: d.similarProjectIds, subRegion: u(d.subRegion), localityName: u(d.locality) };
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/* ---------------- Listings ---------------- */

const CATEGORY: Record<PropertySearchCriteria["category"], string> = { homes: "home", offices: "office", retail: "retail", industrial: "industrial", land: "land" };

/**
 * The search's criteria as the service's query. The values are the ones the backend body carried
 * (toListingFilters: master ids, parking "4+" as 4 and ">", unit type names), so results match.
 */
export function listingSearchParams(c: PropertySearchCriteria, projectNames: string[] = []) {
  const f = toListingFilters(c, projectNames);
  const first = (v: string[] | undefined) => (v?.[0] !== undefined ? Number(v[0]) : undefined);
  return params({
    category: CATEGORY[c.category],
    purpose: c.intent === "rent" ? "rent" : "sale",
    city: f.city,
    q: c.q.trim(),
    locality: c.localities,
    project: projectNames,
    unitType: f.project_type,
    bhk: f.bhk,
    furnishing: f.furnishing,
    availability: f.availability,
    minBudget: first(f.minBudget),
    maxBudget: first(f.maxBudget),
    minArea: first(f.minArea),
    maxArea: first(f.maxArea),
    buildingType: f.building_type,
    bathrooms: f.no_of_bathrooms,
    balconies: f.no_of_balconies,
    parkings: f.no_of_parkings,
    buildingAge: f.building_age,
    floorRange: f.floor_range,
    timeOnRezide: f.time_on_rezide,
    media: f.listing_with,
    exitDirection: f.exit_direction,
    preferredApartment: f.preffered_apartment,
    // The service sorts area numerically itself: no local copy of the city is needed for it.
    sort: c.sort,
    page: c.page,
    perPage: Math.min(c.perPage, 50),
  });
}

/** A service card as the backend's listing record, which toProperty reads. */
export function toListingRecord(card: ServiceListingCard): BackendListing {
  const rent = card.purpose === "rent";
  const photos = mediaItems(card.images);
  const project = card.project
    ? {
        _id: card.project.id,
        general_information: { project_name: u(card.project.name) },
        media: card.photoSource === "project" ? { images: photos } : {},
      }
    : undefined;
  return {
    _id: card.id,
    listing_id: u(card.listingCode),
    listing_type: card.category,
    createdAt: u(card.listedAt),
    lastUpdate: u(card.updatedAt),
    firm_name: u(card.realtor.firmName),
    video: card.media.video ? "video" : null,
    vrTour: card.media.vrTour ? "vr-tour" : "",
    priceHide: card.price.hidden,
    ...(card.projectName ? { property_details: { project_name: card.projectName } } : {}),
    broker_and_agent: { broker_id: u(card.realtor.brokerId), firm_id: u(card.realtor.firmId) },
    images: {
      apartment: card.photoSource === "listing" ? photos : [],
      sample_flats: card.photoSource === "sample-flat" ? photos : undefined,
    },
    listing_address: {
      city: u(card.location.city),
      sub_region: u(card.location.locality),
      locality: u(card.location.localityName),
      ...(card.location.coordinates ? { latitude: card.location.coordinates.lat, longitude: card.location.coordinates.lng } : {}),
    },
    listing_details: {
      listing_status: "approved",
      listing_name: card.title,
      listing_location: u(card.location.label),
      unit_type: u(card.unitType),
      area: u(card.area.value),
      area_type: u(card.area.type),
      ...(card.bhk ? { bhk: { name: card.bhk } } : {}),
      no_of_bathrooms: u(card.bathrooms),
      no_of_parkings: u(card.parkings),
      no_of_balconies: u(card.balconies),
      exit_direction: u(card.facing),
      ...(project ? { project } : {}),
    },
    commercial_details: {
      property_purpose: card.purpose ?? undefined,
      ...(rent ? { monthly_rent: u(card.price.amount) } : { property_price: u(card.price.amount) }),
      security_amount: u(card.price.deposit),
      avg_rate_per_sqft: u(card.price.ratePerSqft),
      ...(card.furnishing ? { furnishing: { name: card.furnishing } } : {}),
      ...(card.availability.status ? { availablility_status: { name: card.availability.status } } : {}),
      available_from: u(card.availability.availableFrom),
    },
  } as BackendListing;
}

/** The realtor as the card and its popup show them, so neither looks their profile up. */
const realtorOf = ({ realtor: r }: ServiceListingCard): Pick<Property, "realtorProfile"> =>
  r.name ? { realtorProfile: { name: r.name, firstName: r.firstName ?? "", photo: r.photoKey ? uploadUrl(r.photoKey) : "", since: r.since ?? "", languages: r.languages ?? [], maskedPhone: r.maskedPhone ?? "" } } : {};

export const toServiceProperty = (card: ServiceListingCard): Property => ({ ...toProperty(toListingRecord(card)), ...realtorOf(card) });

type ListingPage = { data: ServiceListingCard[]; meta: Meta; counts?: { sale: number; rent: number } };

export async function serviceSearchListings(c: PropertySearchCriteria, projectNames: string[] = []): Promise<Paginated<Property>> {
  const { data } = await frontendService.get<ListingPage>("/v2/customers/listings", { params: listingSearchParams(c, projectNames) });
  if (!Array.isArray(data?.data) || !data.meta) throw new ApiError("The listings service returned an invalid page.", 502);
  return {
    items: data.data.map(toServiceProperty),
    total: data.meta.total,
    page: c.page,
    perPage: c.perPage,
    pageCount: Math.max(1, Math.ceil(data.meta.total / c.perPage)),
  };
}

export async function serviceCountListings(c: PropertySearchCriteria, projectNames: string[] = []): Promise<number> {
  const { data } = await frontendService.get<{ total?: number }>("/v2/customers/listings", { params: { ...listingSearchParams({ ...c, page: 1 }, projectNames), countOnly: true } });
  if (!Number.isSafeInteger(data?.total)) throw new ApiError("The listings service returned an invalid result count.", 502);
  return data.total as number;
}

/** A home-page rail card from the service: `total` is its link's list total, `count`/`plus` as the card shows it. */
export type ServiceRailCard = { label: string; total: number; count: number; plus: boolean; min?: number; max?: number; image?: string };
export type ServiceListingRail = "budget" | "type" | "bhk" | "area" | "locality";

/** One home-page rail tab: every card counted in one service request (one aggregation), as its list counts it. */
export async function serviceListingRail(intent: Intent, city: string, category: PropertySearchCriteria["category"], rail: ServiceListingRail): Promise<ServiceRailCard[]> {
  const { data } = await frontendService.get<{ cards?: ServiceRailCard[] }>("/v2/customers/listings/rails", {
    params: { city: toBackendCity(city), purpose: intent === "rent" ? "rent" : "sale", category: CATEGORY[category], rail },
  });
  if (!Array.isArray(data?.cards)) throw new ApiError("The listings service returned no rail cards.", 502);
  return data.cards;
}

/** Other units like this one: same project (by name, then id), BHK and purpose. */
export async function serviceSimilarListings(property: Property, limit: number): Promise<Property[]> {
  if (!property.projectId || !property.projectName || !property.bhkLabel) return [];
  const { data } = await frontendService.get<ListingPage>("/v2/customers/listings", {
    params: params({ category: CATEGORY[property.category], purpose: property.intent === "rent" ? "rent" : "sale", project: [property.projectName], bhk: [property.bhkLabel], perPage: capPageSizeIn({ pageSize: limit + 1 }).pageSize }),
  });
  return (data?.data ?? [])
    .map(toServiceProperty)
    .filter((p) => p.id !== property.id && p.projectId === property.projectId && p.intent === property.intent && p.bhkLabel === property.bhkLabel)
    .slice(0, limit);
}

/** The listing record for a page, from the service's detail (hide flags already applied there). */
export function toListingDetailRecord(d: ServiceListingDetail): BackendListing {
  const base = toListingRecord(d);
  const info = d.projectInfo;
  const configId = d.rooms.length ? "service-unit-configuration" : undefined;
  return {
    ...base,
    video: u(d.videoKey),
    vrTour: d.vrTourUrl ?? "",
    key_features: d.keyFeatures,
    apartmentAmenities: d.apartmentAmenities,
    furnishingAmenities: d.furnishingAmenities,
    images: {
      apartment: mediaItems(d.gallery.apartment),
      sample_flats: base.images?.sample_flats,
      amenities: mediaItems(d.gallery.amenities ?? []),
      plans: mediaItems(d.gallery.plans),
      ext_view_day: mediaItems(d.gallery.exteriorDay),
    },
    listing_address: { ...base.listing_address, region: u(d.details.region) },
    listing_details: {
      ...base.listing_details,
      listing_status: d.verified ? "approved" : "pending",
      region: u(d.details.region),
      project_type: u(d.details.buildingType),
      building_age: d.details.buildingAge ?? u(d.details.buildingAgeLabel),
      entry_direction: u(d.details.entryDirection),
      view: u(d.details.view),
      ...(d.details.flooring ? { flooring: { name: d.details.flooring } } : {}),
      no_of_lifts: u(d.details.lifts),
      projectHide: d.projectHidden,
      unitHide: false,
      floorHide: false,
      unit_no: { display_unit: u(d.details.unitNo), levelName: u(d.details.floorLabel), tower_name: u(d.details.tower), config_id: configId },
      floor_no: u(d.details.floor),
      total_floor: u(d.details.totalFloors),
      ...(info
        ? {
            project: {
              _id: info.id,
              general_information: { project_name: u(info.name) },
              locality_and_address: {
                address: { city: u(info.city), locality: u(info.locality), sub_region: u(info.subRegion), region: u(info.region) },
                ...(info.coordinates ? { coordinates: { latitude: info.coordinates.lat, longitude: info.coordinates.lng } } : {}),
              },
              media: { images: mediaItems(info.photos), amenities: mediaItems(info.amenityImages) },
              configuration: configId ? [{ _id: configId, layout: "Habitable", partitions: d.rooms.map((r) => ({ name: r.name, length: u(r.length), breadth: u(r.breadth), total_area: u(r.area) })) }] : [],
              amenities: info.amenities,
            },
          }
        : {}),
    },
    commercial_details: {
      ...base.commercial_details,
      visit_day: u(d.visit.day),
      particular_day: u(d.visit.particularDay),
      // Back to the backend's "2024-02-24 10:00:00" wall-clock text, which the visit-time label reads.
      start_time: backendTime(d.visit.startTime),
      end_time: backendTime(d.visit.endTime),
      current_occupation_status: u(d.visit.occupancy),
    },
  } as BackendListing;
}

/** The service's ISO time ("2024-02-24T10:00:00.000Z", read from zone-less text as UTC) as that text again. */
const backendTime = (iso: string | null) => (iso ? iso.replace("T", " ").replace(/Z$/, "") : undefined);

/** A live listing's page from the service (by id or listing code). */
export async function serviceListingDetail(id: string): Promise<Property> {
  const { data } = await frontendService.get<{ data: ServiceListingDetail }>(`/v2/customers/listings/${encodeURIComponent(id)}`);
  const d = data?.data;
  if (!d?.id) throw new ApiError("Couldn't load this listing.", 502);
  // The service builds the enquiry reference from the parts the owner shows only.
  return { ...toProperty(toListingDetailRecord(d)), ...realtorOf(d), enquiryReference: d.enquiryReference ?? undefined };
}

/* ---------------- Developers ---------------- */

/**
 * A developer's record, in the shape of the backend's GET /repository/developer/{id} (the service keeps
 * it key for key, with PAN and bank details masked), so callers read it as they read the backend's.
 * Rejects with a 404 ApiError for an unknown developer, as the backend client does.
 */
export async function serviceDeveloper<T extends { general_information?: unknown }>(id: string): Promise<T> {
  const { data } = await frontendService.get<T>(`/v2/customers/developer/${encodeURIComponent(id)}`);
  if (!data?.general_information) throw new ApiError("The developers service returned an invalid developer.", 502);
  return data;
}
