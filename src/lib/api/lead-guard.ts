import "server-only";
import { setBounded } from "@/lib/bounded-cache";
import { clientIp, sameSiteOrigins } from "./client-ip";
import { ProxyError } from "./rezide-upstream";

const WINDOW = 10 * 60_000;
/** Enquiries per 10 minutes for this whole server process. */
const GLOBAL_MAX = 100;
/** Enquiries per 10 minutes per visitor, when the visitor's IP is known (see ./client-ip.ts). */
const PER_IP_MAX = 5;

/** On globalThis so every route bundle in the process counts against the same limits (FE-6). */
const LIMITS_KEY = Symbol.for("rezide.leadLimits.v1");
const store = globalThis as typeof globalThis & { [LIMITS_KEY]?: Map<string, { at: number; count: number }> };
const limits = (store[LIMITS_KEY] ??= new Map<string, { at: number; count: number }>());

/**
 * Same-site, JSON-only, rate-limited lead submissions. Per-process limits: an overall cap, plus a
 * per-visitor cap when the visitor's IP is known. An unknown visitor is no longer counted in one
 * bucket shared by everyone (incident review FE-11).
 */
export function guardLead(request: Request, now = Date.now()) {
  const origin = request.headers.get("origin");
  if ((origin && !sameSiteOrigins(request).has(origin)) || request.headers.get("sec-fetch-site") === "cross-site") throw new ProxyError("This request is not allowed.", 403);
  if (!request.headers.get("content-type")?.includes("application/json")) throw new ProxyError("Send a JSON request.", 415);
  const ip = clientIp(request);
  const buckets: [string, number][] = [["global", GLOBAL_MAX], ...(ip ? [[`ip:${ip}`, PER_IP_MAX] as [string, number]] : [])];
  // Check every bucket before counting, so a refused request doesn't use up another bucket.
  const entries = buckets.map(([key, max]) => {
    const hit = limits.get(key);
    const entry = hit && now - hit.at < WINDOW ? hit : { at: now, count: 0 };
    if (entry.count >= max) throw new ProxyError("Too many enquiries. Please try again later.", 429);
    return [key, entry] as const;
  });
  for (const [key, entry] of entries) setBounded(limits, key, { ...entry, count: entry.count + 1 }, 5000, WINDOW, now);
}

export function checkLeadBot(input: Record<string, unknown>) {
  if (typeof input.website !== "undefined" && input.website !== "") throw new ProxyError("This request could not be accepted.", 422);
}

/** Forgets every count (tests). */
export const resetLeadLimits = () => limits.clear();
