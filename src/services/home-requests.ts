import { api } from "@/lib/api/client";
import type { Intent, ProjectStatus, PropertyCategory } from "@/types/models";
import type { ProjectRail, ProjectRailData, PropertyRail, PropertyRailData } from "./home";

/*
 * How the home pages ask for their tabs. The server's side (./home) is imported only inside the server
 * check, so it stays out of the browser's JavaScript, as in ./property-requests (performance audit PERF-95).
 */

/** A count as the backend words it: "326+ listings" is at least 326. */
export type HomeCount = { count: number; plus: boolean };

/**
 * A listing count as a card shows it, worded as the project cards are: above 115 the card shows 15
 * fewer with a "+", so it never promises more than its list; above 10 it carries a "+".
 */
export function shownCount(total: number): HomeCount {
  const count = total > 115 ? total - 15 : total;
  return { count, plus: count > 10 };
}

/**
 * One Properties home tab. In the browser it comes from this app's server (/api/home/properties),
 * which loads it from the backend once per city, purpose, category and tab every few minutes and
 * shares it with every visitor.
 */
export async function fetchPropertyRail<R extends PropertyRail>(intent: Intent, city: string, category: PropertyCategory, rail: R): Promise<PropertyRailData[R]> {
  if (typeof window === "undefined") return (await import("./home")).sharedPropertyRail(intent, city, category, rail);
  const { data } = await api.get<PropertyRailData[R]>("/api/home/properties", { baseURL: "", params: { intent, city, category, rail } });
  return data;
}

/** One Projects home tab, shared the same way (/api/home/projects). */
export async function fetchProjectRail<R extends ProjectRail>(city: string, status: ProjectStatus, rail: R): Promise<ProjectRailData[R]> {
  if (typeof window === "undefined") return (await import("./home")).sharedProjectRail(city, status, rail);
  const { data } = await api.get<ProjectRailData[R]>("/api/home/projects", { baseURL: "", params: { city, status, rail } });
  return data;
}
