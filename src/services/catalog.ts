import { api } from "@/lib/api/client";
import { serializeProjectCriteria } from "@/features/search/criteria";
import type { PropertyGroupBy, PropertyGroupSummary } from "@/features/search/match";
import type {
  Firm,
  Paginated,
  Project,
  ProjectSearchCriteria,
  Property,
  Realtor,
  RealtorSearchCriteria,
} from "@/types/models";
import type { getCompareListings } from "./compare-listings";

/*
 * Read-only catalogue endpoints: properties, projects, realtors and firms. The server's side (./projects,
 * ./compare-listings, ./realtors) is imported only inside the server check, so it stays out of the
 * browser's JavaScript, as in ./property-requests (performance audit PERF-95).
 */

export type { PropertyGroupBy, PropertyGroupSummary };
export type PropertyGroups = { groupBy: PropertyGroupBy; groups: PropertyGroupSummary[] };
export type PropertyConfigurationOption = {
  id: string;
  name: string;
  property: Property;
};
/** Query of GET /properties/stats (same parameter names as the search). */
export type PropertyStatsQuery = { city: string; intent: string; category: string };

const toParams = (sp: URLSearchParams) => {
  const out: Record<string, string | string[]> = {};
  for (const key of new Set(sp.keys())) {
    const values = sp.getAll(key);
    out[key] = values.length > 1 ? values : values[0];
  }
  return out;
};

export type PropertyDetail = {
  property: Property;
  realtor: Realtor | null;
  similar: Property[];
  configurations?: {
    id: string;
    name: string;
    property: Property;
  }[];
  /** The project the unit belongs to, when any (detail-page project card). */
  project?: Project | null;
  /** Live listings in that project. */
  projectStock?: { sale: number; rent: number };
};
export type PropertyStats = {
  total: number;
  byLocality: Record<string, number>;
  byUnitType: Record<string, number>;
  byBhk: Record<string, number>;
  byBudget: Record<string, number>;
  /** Keyed `min-max` in sq ft (max empty for open-ended), see AREA_BANDS. */
  byArea: Record<string, number>;
};
export type DeveloperStats = { total: number; rtm: number; uc: number; nl: number; cities: string[] };
export type ProjectDetail = {
  project: Project;
  listings: Property[];
  similar?: Project[];
  nearby?: Project[];
  /** Counts across the developer's projects on Rezide. */
  developer?: DeveloperStats;
};
export type ProjectStats = {
  total: number;
  byStatus: Record<string, number>;
  byLocality: Record<string, number>;
  byBudget: Record<string, number>;
  byYear: Record<string, number>;
};
/** An agent with counts of their own live listings, for team and "other agents" cards. */
export type AgentSummary = { realtor: Realtor; saleCount: number; rentCount: number };
export type RealtorDetail = {
  realtor: Realtor;
  listings: Property[];
  /** The agent's firm, when known. */
  firm?: Firm | null;
  /** Colleagues first, then other agents in the same city. */
  others?: AgentSummary[];
};
export type FirmDetail = { firm: Firm; team: AgentSummary[]; listings: Property[] };

/*
 * Listing search, detail and groups (fetchProperties, fetchProperty, fetchPropertyGroups)
 * are live: see ./properties.ts.
 */

export async function fetchPropertyStats({ city, intent, category }: PropertyStatsQuery) {
  // `type` is the category, as in GET /properties.
  const { data } = await api.get<PropertyStats>("/properties/stats", { params: { city, intent, type: category } });
  return data;
}

/** Projects: on the server they call the backend; in the browser they go through this app's /api routes. */
export async function fetchProjects(criteria: ProjectSearchCriteria, signal?: AbortSignal) {
  if (typeof window === "undefined") return (await import("./projects")).searchProjects(criteria);
  const { data } = await api.get<Paginated<Project>>("/api/projects", {
    baseURL: "",
    params: toParams(serializeProjectCriteria(criteria)),
    signal,
  });
  return data;
}

/** How many projects a search would find, for the filter dialogs' live count (FE-20). */
export async function fetchProjectCount(criteria: ProjectSearchCriteria, signal?: AbortSignal): Promise<number> {
  if (typeof window === "undefined") return (await import("./projects")).countProjects(criteria);
  const { data } = await api.get<{ total: number }>("/api/projects", {
    baseURL: "",
    params: { ...toParams(serializeProjectCriteria(criteria)), count: "1" },
    // A count the user has already ticked past is cancelled, so it doesn't hold up the next one.
    signal,
  });
  return data.total;
}

/** Specific projects by id, for the listings' Projects view. */
export async function fetchProjectsByIds(ids: string[], city: string) {
  if (typeof window === "undefined") return (await import("./projects")).getProjectsByIds(ids, city);
  const { data } = await api.get<Paginated<Project>>("/api/projects", { baseURL: "", params: { ids, city } });
  return data;
}

/** The Sale / Rental compare table (see ./compare-listings). */
export async function fetchCompareListings(ids: string[]) {
  if (typeof window === "undefined") return (await import("./compare-listings")).getCompareListings(ids);
  const params = new URLSearchParams();
  ids.forEach(id => params.append("ids", id));
  const response = await fetch(`/api/compare/listings?${params}`, { cache: "no-store" });
  if (!response.ok) throw new Error("Couldn't load comparison listings. Please try again.");
  const data: Awaited<ReturnType<typeof getCompareListings>> = await response.json();
  if (!Array.isArray(data.listings)) {
    throw new Error("Invalid comparison response. Please retry.");
  }
  return data;
}

export async function fetchCompareProjects(query: string) {
  if (typeof window === "undefined") return (await import("./compare-listings")).searchCompareProjects(query);
  const { data } = await api.get<{ id: string; name: string }[]>("/api/compare/listings", { baseURL: "", params: { projects: query } });
  return data;
}

export async function fetchCompareUnits(projectId: string, projectName: string, purpose: "sale" | "rent") {
  if (typeof window === "undefined") return (await import("./compare-listings")).compareUnits(projectId, projectName, purpose);
  const { data } = await api.get<{ id: string; name: string }[]>("/api/compare/listings", { baseURL: "", params: { project: projectId, name: projectName, purpose } });
  return data;
}

/** Compare Project's "Select project" list (see findProjectsByNames). */
export async function fetchProjectsByNames(names: string[]) {
  if (typeof window === "undefined") return (await import("./projects")).findProjectsByNames(names);
  const { data } = await api.get<{ id: string; name: string }[]>("/api/projects", { baseURL: "", params: { names: names.length ? names : [""] } });
  return data;
}

export async function fetchProject(id: string) {
  if (typeof window === "undefined") return (await import("./projects")).getProjectDetail(id);
  const { data } = await api.get<ProjectDetail>(`/api/projects/${encodeURIComponent(id)}`, { baseURL: "" });
  return data;
}

export async function fetchProjectStats(city: string, status?: string) {
  const { data } = await api.get<ProjectStats>("/projects/stats", { params: { city, status } });
  return data;
}

/** Realtor directory page size; the finder shows a single page. */
export const REALTORS_PER_PAGE = 50;

/** Realtors and firms: on the server they call the backend; in the browser they go through this app's /api routes, as private fields must not reach it. */
export async function fetchRealtors(c: RealtorSearchCriteria, page = 1, perPage = REALTORS_PER_PAGE) {
  if (typeof window === "undefined") return (await import("./realtors")).searchRealtors(c, page, perPage);
  const { data } = await api.get<Paginated<Realtor>>("/api/realtors", {
    // This app's own route, not the backend: no base URL.
    baseURL: "",
    params: {
      city: c.city,
      by: c.by,
      q: c.q || undefined,
      spec: c.specializations.length ? c.specializations : undefined,
      loc: c.locality || undefined,
      lang: c.language || undefined,
      gender: c.gender || undefined,
      page: page > 1 ? page : undefined,
      per: perPage,
    },
  });
  return data;
}

export async function fetchRealtor(id: string) {
  if (typeof window === "undefined") return (await import("./realtors")).getRealtorDetail(id);
  const { data } = await api.get<RealtorDetail>(`/api/realtors/${encodeURIComponent(id)}`, { baseURL: "" });
  return data;
}

/** A realtor's "Other agents" only: no listings are loaded for it (performance audit PERF-33). */
export async function fetchRealtorColleagues(id: string): Promise<AgentSummary[]> {
  if (typeof window === "undefined") return (await import("./realtors")).getRealtorColleagues(id);
  const { data } = await api.get<{ others: AgentSummary[] }>(`/api/realtors/${encodeURIComponent(id)}`, { baseURL: "", params: { only: "others" } });
  return data.others;
}

export async function fetchFirm(slug: string) {
  if (typeof window === "undefined") return (await import("./realtors")).getFirmDetail(slug);
  const { data } = await api.get<FirmDetail>(`/api/firms/${encodeURIComponent(slug)}`, { baseURL: "" });
  return data;
}

/** Agent profile addressed by firm and agent slug, as in /realtors/<firm>/<agent>. */
export async function fetchFirmAgent(firmSlug: string, agentSlug: string) {
  if (typeof window === "undefined") return (await import("./realtors")).getFirmAgentDetail(firmSlug, agentSlug);
  const { data } = await api.get<RealtorDetail>(`/api/firms/${encodeURIComponent(firmSlug)}/agents/${encodeURIComponent(agentSlug)}`, { baseURL: "" });
  return data;
}
