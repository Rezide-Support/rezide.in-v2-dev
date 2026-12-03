import { responseArray } from "@/lib/arrays";
import { sharedCache } from "@/lib/shared-cache";
import { api } from "@/lib/api/client";
import { defaultPropertyCriteria } from "@/features/search/criteria";
import { AREA_BANDS } from "@/lib/constants";
import type { Intent, ProjectStatus, PropertyCategory } from "@/types/models";
import { toBackendCity } from "./locations";
import {
  fetchProperties,
  fetchPropertyFacets,
  fetchPropertyGroups,
} from "./properties";
import { cdnImage } from "./property-mapper";
import { serviceListingRail, usesFrontendService, type ServiceListingRail } from "./frontend-service";

/*
 * Home page rails from the Rezide backend (public reads, never mocked). Budget,
 * possession and localities take a city, and listing budgets a property type.
 * byType and byBhk take the city too, so each card counts the list it opens.
 * Contract: docs/API.md → Home page rails.
 */

const PROJECT_HOME = "/inventory/project/home-page";
const LISTING_HOME = "/inventory/listing/home-page";

/** The backend's property_type for a category. Its API doc has no type for industrial. */
const PROPERTY_TYPES: Partial<Record<PropertyCategory, string>> = {
  homes: "home",
  offices: "office",
  retail: "retail",
  land: "land",
};

/** A count as the backend words it: "326+ listings" is at least 326. */
export type HomeCount = { count: number; plus: boolean };

/** "326+ listings" → { count: 326, plus: true }; anything else counts as none. */
export function parseCount(text: unknown): HomeCount {
  const m = typeof text === "string" ? text.match(/(\d[\d,]*)(\+?)/) : null;
  return m
    ? { count: Number(m[1].replace(/,/g, "")), plus: m[2] === "+" }
    : { count: 0, plus: false };
}

export type HomeLocality = {
  name: string;
  image?: string;
  forSale: number;
  forRent: number;
  projects: number;
  /** The listing count as its card shows it, when the source words it (the listings service). */
  shown?: HomeCount;
};
export type HomeBudget = HomeCount & {
  label: string;
  min?: number;
  max?: number;
};
export type HomeOption = HomeCount & { label: string };
export type HomeArea = HomeCount & {
  label: string;
  min?: number;
  max?: number;
};

/**
 * A listing count as a card shows it, worded as the project cards are: above 115 the card shows 15
 * fewer with a "+", so it never promises more than its list; above 10 it carries a "+".
 */
export function shownCount(total: number): HomeCount {
  const count = total > 115 ? total - 15 : total;
  return { count, plus: count > 10 };
}

type BackendLocality = {
  locality?: string;
  media?: { url?: string }[];
  totalProjects?: number;
  totalPropertiesForSale?: number;
  totalPropertiesForRent?: number;
};
type BackendBudget = {
  budgetCategory?: string;
  min?: number | null;
  max?: number | null;
  totalListings?: string;
  totalProjects?: string;
};
type BackendUnitType = { unitType?: string; totalListings?: string };
type BackendBhk = { bhkType?: string; totalListings?: string };
/** `possessionYear` is text ("3+ yr") on the open-ended "Beyond" row. */
type BackendPossession = {
  period?: string;
  possessionYear?: number | string;
  totalProjects?: string;
};

export const toLocality = (l: BackendLocality): HomeLocality => {
  const photo = l.media?.[0]?.url;
  return {
    name: (l.locality ?? "").trim(),
    image: photo ? cdnImage(photo) : undefined,
    forSale: l.totalPropertiesForSale ?? 0,
    forRent: l.totalPropertiesForRent ?? 0,
    projects: l.totalProjects ?? 0,
  };
};

const toBudget = (b: BackendBudget, total: string | undefined): HomeBudget => ({
  label: (b.budgetCategory ?? "").trim(),
  // 0 and null both mean "no bound" in a search.
  min: b.min || undefined,
  max: b.max ?? undefined,
  ...parseCount(total),
});

const toLocalities = (data: unknown) =>
  (Array.isArray(data) ? (data as BackendLocality[]) : [])
    .map(toLocality)
    .filter((l) => l.name);

/** `localityCity` is the city the localities are in, for their links. */
type Localities = { localities: HomeLocality[]; localityCity: string };

/**
 * A city's top localities. Never another city's: the old fallback to Mumbai's popular localities
 * (when this endpoint answered 404) showed Mumbai's cards under any city's heading.
 */
async function fetchLocalities(city: string, status?: string, property?: "sale" | "rent"): Promise<Localities> {
  const { data } = await api.get(`${PROJECT_HOME}/locality/city`, {
    // The Projects home sends its tab, so each tab counts only its own projects (count-mismatch report F2).
    params: { city: toBackendCity(city), ...(status ? { status } : {}), ...(property ? { property } : {}) },
  });
  return { localities: toLocalities(data), localityCity: city };
}

/** The Properties home tabs: each one is loaded on its own, only when it is opened. */
export type PropertyRail = "loc" | "budget" | "type" | "size";
/** What each Properties tab gets: only the cards that tab shows. `areas` are only for categories other than homes. */
export type PropertyRailData = {
  loc: Localities;
  budget: { budgets: HomeBudget[] };
  type: { unitTypes: HomeOption[] };
  size: { bhks: HomeOption[]; areas: HomeArea[] };
};
export const PROPERTY_RAILS: readonly PropertyRail[] = ["loc", "budget", "type", "size"];

/**
 * Server only: one Properties home tab, straight from the backend (use fetchPropertyRail). The
 * backend's rails only cover homes, apart from budgets, so other categories count their locations,
 * types and sizes from the listings themselves.
 */
export async function loadPropertyRail<R extends PropertyRail>(
  intent: Intent,
  city: string,
  category: PropertyCategory,
  rail: R,
): Promise<PropertyRailData[R]> {
  return (await loadAnyPropertyRail(intent, city, category, rail)) as PropertyRailData[R];
}

/**
 * One tab from the listings service, which also serves the lists the cards open: each card is
 * counted with its list's own filter, every card of the tab in one request (one aggregation). Homes'
 * Location tab stays on the backend's locality endpoint (its cards carry the localities' photos).
 */
async function loadServicePropertyRail(intent: Intent, city: string, category: PropertyCategory, rail: PropertyRail): Promise<PropertyRailData[PropertyRail]> {
  const cards = (name: ServiceListingRail) => serviceListingRail(intent, city, category, name);
  switch (rail) {
    case "loc": {
      if (category === "homes") return fetchLocalities(city, undefined, intent === "rent" ? "rent" : "sale");
      const localities = (await cards("locality")).map((c) => ({
        name: c.label,
        image: c.image ? cdnImage(c.image) : undefined,
        forSale: c.total,
        forRent: c.total,
        projects: 0,
        shown: { count: c.count, plus: c.plus },
      }));
      return { localities, localityCity: city };
    }
    case "budget":
      return { budgets: (await cards("budget")).map((c) => ({ label: c.label, min: c.min || undefined, max: c.max ?? undefined, count: c.count, plus: c.plus })) };
    case "type":
      return { unitTypes: (await cards("type")).map((c) => ({ label: c.label, count: c.count, plus: c.plus })) };
    default:
      return category === "homes"
        ? { bhks: (await cards("bhk")).map((c) => ({ label: c.label, count: c.count, plus: c.plus })), areas: [] }
        : { bhks: [], areas: (await cards("area")).map((c) => ({ label: c.label, min: c.min, max: c.max, count: c.count, plus: c.plus })) };
  }
}

async function loadAnyPropertyRail(
  intent: Intent,
  city: string,
  category: PropertyCategory,
  rail: PropertyRail,
): Promise<PropertyRailData[PropertyRail]> {
  // The lists come from the listings service when it is on, so the cards must too.
  if (usesFrontendService("listings")) return loadServicePropertyRail(intent, city, category, rail);
  const property = intent === "rent" ? "rent" : "sale";
  const propertyType = PROPERTY_TYPES[category];
  const listing = <T>(subType: string, filters = {}) =>
    api
      .get<T[]>(LISTING_HOME, { params: { property, subType, ...filters } })
      .then((r) => responseArray<T>(r.data));

  if (rail === "budget") {
    // The API doc has no property_type for industrial, so it gets no budgets (and no call).
    const budgets = propertyType
      ? await listing<BackendBudget>("byBudget", { city: toBackendCity(city), property_type: propertyType })
      : [];
    return { budgets: budgets.map((b) => toBudget(b, b.totalListings)) };
  }

  if (category === "homes") {
    switch (rail) {
      case "loc":
        return fetchLocalities(city, undefined, property);
      case "type": {
        const unitTypes = await listing<BackendUnitType>("byType", { city: toBackendCity(city) });
        return { unitTypes: unitTypes.map((t) => ({ label: (t.unitType ?? "").trim(), ...parseCount(t.totalListings) })) };
      }
      default: {
        const bhks = await listing<BackendBhk>("byBhk", { city: toBackendCity(city) });
        return { bhks: bhks.map((b) => ({ label: (b.bhkType ?? "").trim(), ...parseCount(b.totalListings) })), areas: [] };
      }
    }
  }

  const criteria = defaultPropertyCriteria({ city, intent, category });
  switch (rail) {
    case "loc": {
      const groups = await fetchPropertyGroups(criteria, "locality");
      const localities = [...groups.groups]
        .sort((a, b) => b.count - a.count)
        .map((g) => ({ name: g.key, image: g.image ?? undefined, forSale: g.count, forRent: g.count, projects: g.projectCount }));
      return { localities, localityCity: city };
    }
    case "type": {
      const facets = await fetchPropertyFacets(criteria);
      const unitTypes = Object.entries(facets.facets.unitTypes)
        .sort(([, a], [, b]) => b - a)
        .map(([label, count]) => ({ label, count, plus: false }));
      return { unitTypes };
    }
    default: {
      // Each count is the search its card links to.
      const areas = await Promise.all(
        AREA_BANDS.map((band) =>
          fetchProperties({ ...criteria, areaMin: band.min, areaMax: band.max, perPage: 1 }).then((page) => ({ ...band, ...shownCount(page.total) })),
        ),
      );
      return { bhks: [], areas };
    }
  }
}

export type HomePossession = HomeCount & { label: string; year?: number };

/** The backend's wording for each status (the `status` the possession, budget and locality endpoints take). */
const POSSESSION_STATUS: Record<ProjectStatus, string> = {
  uc: "Under Construction",
  rtm: "Ready to Move",
  nl: "New Launches",
};

/** The Projects home tabs (Possession/Age/Recency, Budget, Location): each one is loaded on its own. */
export type ProjectRail = "year" | "budget" | "loc";
export type ProjectRailData = {
  year: { possession: HomePossession[] };
  budget: { budgets: HomeBudget[] };
  loc: Localities;
};
export const PROJECT_RAILS: readonly ProjectRail[] = ["year", "budget", "loc"];

/**
 * Server only: one Projects home tab, straight from the backend (use fetchProjectRail). Every rail
 * asks for the open status ("Under Construction", "Ready to Move", "New Launches"), so the Budget and
 * Location cards count only that status's projects, as the projects page does (count-mismatch report
 * F1/F2). The possession endpoint words its rows per status: possession year (Under Construction),
 * years since completion (Ready to Move) or months since launch (New Launches).
 */
export async function loadProjectRail<R extends ProjectRail>(
  city: string,
  status: ProjectStatus,
  rail: R,
): Promise<ProjectRailData[R]> {
  const params = { city: toBackendCity(city), status: POSSESSION_STATUS[status] };
  let data: ProjectRailData[ProjectRail];
  if (rail === "loc") {
    data = await fetchLocalities(city, POSSESSION_STATUS[status]);
  } else if (rail === "budget") {
    const { data: rows } = await api.get<BackendBudget[]>(`${PROJECT_HOME}/budget`, { params });
    data = { budgets: responseArray<BackendBudget>(rows).map((b) => toBudget(b, b.totalProjects)) };
  } else {
    const { data: rows } = await api.get<BackendPossession[]>(`${PROJECT_HOME}/possession`, { params });
    data = {
      possession: responseArray<BackendPossession>(rows).map((p) => ({
        label: (p.period ?? "").trim(),
        year: typeof p.possessionYear === "number" ? p.possessionYear : undefined,
        ...parseCount(p.totalProjects),
      })),
    };
  }
  return data as ProjectRailData[R];
}

/* ---------------- Shared by every visitor ---------------- */

const isServer = typeof window === "undefined";
/**
 * How long one tab's cards are shared on this server. Each tab is cached on its own, so only the
 * tabs visitors actually open are loaded and kept. The counts move slowly; 5 minutes is plenty fresh.
 */
const HOME_TTL_MS = 5 * 60_000;
/** City × purpose × category × tab (and city × status × tab) entries kept per server process; each is a few KB. */
const homeRails = sharedCache("homeRails.v2", 1000);

/**
 * One Properties home tab. In the browser it comes from this app's server (/api/home/properties),
 * which loads it from the backend once per city, purpose, category and tab every few minutes and
 * shares it with every visitor.
 */
export async function fetchPropertyRail<R extends PropertyRail>(intent: Intent, city: string, category: PropertyCategory, rail: R): Promise<PropertyRailData[R]> {
  if (isServer) return homeRails.get(`properties|${intent}|${city}|${category}|${rail}`, HOME_TTL_MS, () => loadPropertyRail(intent, city, category, rail));
  const { data } = await api.get<PropertyRailData[R]>("/api/home/properties", { baseURL: "", params: { intent, city, category, rail } });
  return data;
}

/** One Projects home tab, shared the same way (/api/home/projects). */
export async function fetchProjectRail<R extends ProjectRail>(city: string, status: ProjectStatus, rail: R): Promise<ProjectRailData[R]> {
  if (isServer) return homeRails.get(`projects|${city}|${status}|${rail}`, HOME_TTL_MS, () => loadProjectRail(city, status, rail));
  const { data } = await api.get<ProjectRailData[R]>("/api/home/projects", { baseURL: "", params: { city, status, rail } });
  return data;
}

/** Forgets the shared rails (tests). */
export const resetHomeRails = () => homeRails.clear();
