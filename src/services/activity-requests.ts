import { api } from "@/lib/api/client";
import type { ActivityItem, ActivityTab, Intent } from "@/types/models";

/*
 * How pages read and change a user's activity. The server's side (./activity) is imported only inside
 * the server check, so it stays out of the browser's JavaScript, as in ./property-requests (performance
 * audit PERF-95).
 */

export const SHORTLIST = (userId: string) => `/shortlist/user/statistic/${encodeURIComponent(userId)}`;
export const VIEWED = (userId: string) => `/user/statistic/last/visit/${encodeURIComponent(userId)}`;

/** Who the activity belongs to. Shared rows are found by phone, the others by id. */
export type ActivityUser = { id: string; phone?: string };

/** How the backend names a listing's purpose in shortlist and view records. */
const listingType = (intent: Intent) => (intent === "rent" ? "rent" : "sale");

export function rowId(value: unknown): string | undefined {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "_id" in value && typeof value._id === "string") return value._id;
  return undefined;
}

/** One account tab: the browser goes through /api/account/activity. */
export async function fetchActivity(tab: ActivityTab, user: ActivityUser): Promise<ActivityItem[]> {
  if (!user.id) return [];
  if (typeof window === "undefined") return (await import("./activity")).getActivity(tab, user);
  const { data } = await api.get<ActivityItem[]>("/api/account/activity", {
    // This app's own route, not the backend: no base URL.
    baseURL: "",
    params: { tab, userId: user.id, phone: user.phone },
  });
  return data;
}

/* ---------------- Shortlist and views (browser) ---------------- */

/** The ids of the user's shortlisted listings and projects. */
export async function fetchShortlistIds(userId: string): Promise<string[]> {
  const { data } = await api.get<{ result?: { shortlist?: { listing_id?: unknown; project_id?: unknown }[] } }>(SHORTLIST(userId));
  return (data.result?.shortlist ?? []).flatMap((row) => {
    const id = rowId(row.project_id) ?? rowId(row.listing_id);
    return id ? [id] : [];
  });
}

/** The ids of listings the user has opened, for the "Viewed" mark on cards. */
export async function fetchViewedIds(userId: string): Promise<string[]> {
  const { data } = await api.get<{ result?: { visits?: { listing_id?: unknown; listing?: { _id?: string } | null }[] } }>(VIEWED(userId));
  return (data.result?.visits ?? []).flatMap((r) => {
    const id = rowId(r.listing_id) ?? r.listing?._id;
    return id ? [id] : [];
  });
}

/**
 * Adds a listing, or a project ("project", as rezide.in's project cards send it), to the shortlist
 * or removes it. The backend can answer 200 without doing it, so that fails too.
 */
export async function setShortlisted(userId: string, listingId: string, intent: Intent | "project", shortlisted: boolean): Promise<void> {
  const { data } = await api.post<{ status?: string }>(SHORTLIST(userId), undefined, {
    params: { listing_id: listingId, action: shortlisted ? "add" : "remove", type: intent === "project" ? "project" : listingType(intent) },
  });
  if (data.status !== "success") throw new Error("The shortlist wasn't updated.");
}

/** Records that the user opened a listing. */
export async function recordView(userId: string, listingId: string, intent: Intent | "project"): Promise<void> {
  await api.post(VIEWED(userId), undefined, { params: { listing_id: listingId, type: intent === "project" ? "project" : listingType(intent) } });
}
