import "server-only";
import { setBounded } from "@/lib/bounded-cache";
import { clientIp } from "./client-ip";
import { ProxyError } from "./proxy-error";

const WINDOW = 60_000;
/** Suggestion searches per minute per visitor, when the visitor's IP is known (see ./client-ip.ts). */
const PER_IP_MAX = 120;
/**
 * Suggestion searches per minute for this whole server process from visitors whose IP is unknown.
 * Before FE-11 they all shared one 120-a-minute bucket; this keeps a ceiling, ten times higher.
 * (Visitors with a known IP have only their own limit, as before.)
 */
const UNKNOWN_VISITORS_MAX = 1200;

/** On globalThis so every route bundle in the process counts against the same limits (FE-6). */
const LIMITS_KEY = Symbol.for("rezide.searchLimits.v1");
const store = globalThis as typeof globalThis & { [LIMITS_KEY]?: Map<string, { at: number; count: number }> };
const limits = (store[LIMITS_KEY] ??= new Map<string, { at: number; count: number }>());

/**
 * Throws a 429 ProxyError once the visitor is over the limit. `scope` gives a route its own
 * counts (e.g. "facets"), so it can't use up the suggestion searches' allowance; without it the
 * suggestion searches' counts are used, as before.
 */
export function guardSearch(request: Request, now = Date.now(), scope?: string) {
  const ip = clientIp(request);
  const prefix = scope ? `${scope}:` : "";
  const buckets: [string, number][] = ip ? [[`${prefix}ip:${ip}`, PER_IP_MAX]] : [[`${prefix}unknown-visitors`, UNKNOWN_VISITORS_MAX]];
  const entries = buckets.map(([key, max]) => {
    const hit = limits.get(key);
    const entry = hit && now - hit.at < WINDOW ? hit : { at: now, count: 0 };
    if (entry.count >= max) throw new ProxyError("Too many searches. Please try again shortly.", 429);
    return [key, entry] as const;
  });
  for (const [key, entry] of entries) setBounded(limits, key, { ...entry, count: entry.count + 1 }, 2000, WINDOW, now);
}

/**
 * guardSearch for a route's own allowance, as the route's answer: the 429 response once the
 * visitor is over the limit, otherwise null (carry on).
 */
export function searchLimitResponse(request: Request, scope: string, now = Date.now()): Response | null {
  try {
    guardSearch(request, now, scope);
    return null;
  } catch (error) {
    if (error instanceof ProxyError) return Response.json({ message: error.message }, { status: error.status });
    throw error;
  }
}

/** Forgets every count (tests). */
export const resetSearchLimits = () => limits.clear();
