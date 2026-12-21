import { NextResponse, type NextRequest } from "next/server";
import { API_SERVER_BASE_URL } from "@/lib/api/origins";
import { developerPath, developerRecordSlug, type DeveloperSlugRecord } from "@/lib/developer-url";
import { localityPath, localityRowSlug, type LocalitySlugRow } from "@/lib/locality-url";
import { projectPath } from "@/lib/project-url";
import { serviceDeveloper, usesFrontendService } from "@/services/frontend-service";
import { isProjectCityIndexReady } from "@/services/project-city-index";
import { getProjectsByIds } from "@/services/projects";
import { sharedCache } from "@/lib/shared-cache";

/*
 * Old links with a bare backend id → a permanent (308) redirect to the page's SEO URL, so search
 * engines move the old URL's ranking to the new one:
 *   /projects/<id> → /projects/<name>-…-<city>-<id>                 (src/lib/project-url.ts)
 *   /locality/<id> → /locality/<locality>-<sub-region>-<city>-<id>   (src/lib/locality-url.ts)
 *   /developers/<id> → /developers/<name>-<city>-<id>                 (src/lib/developer-url.ts)
 *
 * This runs here, before the page, because the pages stream: a redirect() there only sends a
 * <meta> refresh, not an HTTP status. Only bare-id URLs reach this (see `config.matcher`), and the
 * words always come from the same data the page's canonical URL uses. If the lookup fails or
 * finds nothing, the request carries on and the page loads (or 404s) by id.
 */

const LOOKUP_TIMEOUT_MS = 10_000;

/**
 * Found SEO paths, kept for a few hours: old links are mostly crawlers asking for the same ids again,
 * and each lookup cost the backend 1-2 queries (two aggregations for a project). Not-found answers
 * aren't kept (a project's path waits for the city index), and lookups that arrive together share one.
 */
const SEO_PATH_TTL_MS = 6 * 60 * 60_000;
const seoPaths = sharedCache("legacySeoPaths.v1", 5000);

const cachedSeoPath = (section: string, id: string, find: () => Promise<string | undefined>) =>
  seoPaths.get(`${section}|${id.toLowerCase()}`, SEO_PATH_TTL_MS, async () => {
    const path = await find();
    // Rejecting keeps an empty answer out of the cache; the caller treats it as "no redirect".
    if (!path) throw new Error("No SEO path yet");
    return path;
  }).catch(() => undefined);

const getJson = async <T,>(url: string | URL, body?: unknown): Promise<T | undefined> => {
  const response = await fetch(url, {
    method: body === undefined ? "GET" : "POST",
    headers: { Accept: "application/json", ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
  });
  return response.ok ? ((await response.json()) as T) : undefined;
};

/**
 * Rejects after `ms`, so a slow lookup can't hold the request (the page then loads by id). The timer
 * is cleared once the lookup settles, so a fast lookup doesn't leave it pending (performance audit PERF-24).
 */
function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("Lookup timed out")), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

/**
 * A project's slug, from the same server code (and city index) that gives every card its link.
 * Looked up in this server process: it used to call this app's /api/projects at an address built
 * from the request's Host header, which a forged Host could point at another server (FE-12).
 */
async function projectSeoPath(id: string): Promise<string | undefined> {
  const { items } = await within(LOOKUP_TIMEOUT_MS, getProjectsByIds([id], ""));
  // While the city index builds, the slug may lack its city: no permanent redirect to it yet (the page loads by id).
  if (!isProjectCityIndexReady()) return undefined;
  const slug = items.find((p) => p.id === id)?.slug;
  return slug ? projectPath({ id, slug }) : undefined;
}

/** A locality's slug from its list row (found by the name its record gives), as the page makes it. */
async function localitySeoPath(id: string): Promise<string | undefined> {
  const record = await getJson<{ general_information?: { locality_name?: string } }>(`${API_SERVER_BASE_URL}/Repository/Locality/${encodeURIComponent(id)}`);
  const name = record?.general_information?.locality_name?.trim();
  if (!name) return undefined;
  const list = await getJson<{ data?: (LocalitySlugRow & { _id?: string })[] }>(`${API_SERVER_BASE_URL}/Repository/Locality/filter?page=1&pageSize=50`, {
    sub_regions: null,
    regions: null,
    searchQuery: [name],
  });
  const row = list?.data?.find((r) => String(r._id) === id);
  const slug = row ? localityRowSlug(row) : "";
  return slug ? localityPath({ id, slug }) : undefined;
}

/**
 * A developer's slug from its record: name and first office city, as the page makes it. (The
 * record also holds bank details; only those two fields are read.)
 */
async function developerSeoPath(id: string): Promise<string | undefined> {
  const body: (DeveloperSlugRecord & { data?: DeveloperSlugRecord }) | undefined = usesFrontendService("developer-detail")
    ? await serviceDeveloper<DeveloperSlugRecord>(id)
    : await getJson(`${API_SERVER_BASE_URL}/repository/developer/${encodeURIComponent(id)}`);
  const record = body?.general_information ? body : body?.data;
  if (!record?.general_information?.developer_name?.trim()) return undefined;
  const slug = developerRecordSlug(record);
  return slug ? developerPath({ id, slug }) : undefined;
}

export async function proxy(request: NextRequest) {
  const [, section, id] = request.nextUrl.pathname.split("/");
  try {
    const path = await cachedSeoPath(section, id, () =>
      section === "projects" ? projectSeoPath(id) : section === "locality" ? localitySeoPath(id) : developerSeoPath(id));
    if (!path || path === request.nextUrl.pathname) return NextResponse.next();
    const url = request.nextUrl.clone();
    url.pathname = path;
    return NextResponse.redirect(url, 308);
  } catch {
    return NextResponse.next();
  }
}

export const config = {
  // Exactly /projects/<24-hex id>, /locality/<24-hex id> and /developers/<24-hex id>: never
  // /projects/search, the status tabs or SEO URLs.
  matcher: ["/projects/:id([a-fA-F0-9]{24})", "/locality/:id([a-fA-F0-9]{24})", "/developers/:id([a-fA-F0-9]{24})"],
};
