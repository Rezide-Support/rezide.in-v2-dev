import { ProxyError } from "./proxy-error";
export { ProxyError } from "./proxy-error";
import { apiOrigin as origin } from "@/lib/api/origins";
import "server-only";
import { record, text } from "@/features/realtors/directory-model";
import { capPageSizeIn, capPageSizeInUrl } from "@/lib/api/page-size";


const isTimeout = (error: unknown) => ["TimeoutError", "AbortError"].includes(text(record(error).name));

/* ---------------- Response cache (incident review FE-9) ---------------- */

/** Cached responses kept; the least recently used is dropped first. */
const MAX_CACHED = 300;
type Cached = { value: Promise<unknown>; doneAt?: number; ttlMs: number };
/** On globalThis so every route bundle in the process shares one cache. */
const CACHE_KEY = Symbol.for("rezide.upstreamCache.v1");
const store = globalThis as typeof globalThis & { [CACHE_KEY]?: Map<string, Cached> };
const cache = (store[CACHE_KEY] ??= new Map<string, Cached>());

/**
 * A backend read through this server. With `ttl` (seconds) the response is kept in server memory
 * for that long and shared by every visitor; identical requests that arrive together share one
 * call; failures are never kept. Without `ttl` every call goes to the backend (forms, searches).
 *
 * The `ttl` used to be passed only to fetch's cache, which most of these reads (POST) don't get,
 * so every visitor and filter change reached the backend (FE-9). Callers must treat the returned
 * object as read-only: it is shared.
 */
export function upstream(rawPath: string, rawBody?: unknown, ttl = 0, admin = true): Promise<unknown> {
  // Never more than MAX_PAGE_SIZE rows per backend request (src/lib/api/page-size.ts).
  const path = capPageSizeInUrl(rawPath);
  const body = capPageSizeIn(rawBody);
  if (!(ttl > 0)) return request(path, body, admin);
  const key = JSON.stringify([admin, path, body ?? null]);
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && (hit.doneAt === undefined || now - hit.doneAt < hit.ttlMs)) {
    // Least recently used order: a read moves the entry to the end.
    cache.delete(key);
    cache.set(key, hit);
    return hit.value;
  }
  const value = request(path, body, admin);
  const entry: Cached = { value, ttlMs: ttl * 1000 };
  cache.delete(key);
  cache.set(key, entry);
  while (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value as string);
  value.then(
    () => {
      entry.doneAt = Date.now();
    },
    () => {
      if (cache.get(key) === entry) cache.delete(key);
    },
  );
  return value;
}

/** Empties the response cache (tests). */
export const resetUpstreamCache = () => cache.clear();

/**
 * One backend call. Never stored in Next's data cache: upstream()'s memory cache above already keeps
 * the answers that should be kept (with their ttl), so a second copy on disk was written on every
 * cached read and almost never read (PERF-23).
 */
async function request(path: string, body: unknown, admin: boolean): Promise<unknown> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (admin && process.env.REQUEST_SERVICE_SECRET) headers["x-request-service-secret"] = process.env.REQUEST_SERVICE_SECRET;
  let response: Response;
  try {
    response = await fetch(`${origin()}${admin ? "/v1/admin" : "/v1"}${path}`, {
      method: body === undefined ? "GET" : "POST", headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  } catch (error) {
    const timeout = isTimeout(error);
    throw new ProxyError(timeout ? "The realtor service timed out. Please retry." : "The realtor service could not be reached.", timeout ? 504 : 502);
  }
  let result: unknown;
  try { result = await response.json(); } catch (error) {
    if (isTimeout(error)) throw new ProxyError("The realtor service timed out. Please retry.", 504);
    throw new ProxyError(response.ok ? "The realtor service returned an invalid response." : "The service is unavailable. Please retry.", 502);
  }
  if (!response.ok) {
    console.error("Rezide upstream rejected request", { path, status: response.status });
    throw new ProxyError(response.status === 404 ? "The requested resource was not found." : "The service is unavailable. Please retry.", response.status === 404 ? 404 : 502);
  }
  if (result === null || typeof result !== "object") throw new ProxyError("The realtor service returned an invalid response.", 502);
  return result;
}

