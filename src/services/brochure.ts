import "server-only";
import { apiOrigin } from "@/lib/api/origins";
import { sharedCache } from "@/lib/shared-cache";
import { brochureUrlFor } from "./property-mapper";

/*
 * Where a listing's brochure PDF is, for its "Brochure" button. The backend has no field for it, so
 * the two places it can be are probed with HEAD requests: the firm-marked copy first, then the
 * plain upload. The answer is shared by every visitor (performance audit PERF-17): each click used to
 * probe again, waiting up to 5 seconds per probe.
 */

/** How long a found brochure's URL is reused. A replaced file keeps its URL, so this rarely matters. */
const FOUND_TTL_MS = 60 * 60_000;
/** How long "no brochure" is reused, so a newly uploaded one shows up soon. */
const MISSING_TTL_MS = 5 * 60_000;
/** Per probe, as before. */
const PROBE_TIMEOUT_MS = 5000;

const brochures = sharedCache("listingBrochures.v1", 5000);

/** A probe that couldn't tell (timeout, network error, server error): its "no" isn't kept. */
class UncertainProbe extends Error {}

/** The brochure's URL, or null when the listing has none. */
export async function findBrochureUrl(id: string): Promise<string | null> {
  try {
    return await brochures.get(id, (url: string | null) => (url ? FOUND_TTL_MS : MISSING_TTL_MS), () => probe(id));
  } catch {
    // As before, an unclear answer is "no brochure" for this click; the next click probes again.
    return null;
  }
}

async function probe(id: string): Promise<string | null> {
  const firmmark = `${apiOrigin()}/v1/admin/file/upload/${encodeURIComponent(id)}_brochure_firmmark.pdf`;
  const headers: Record<string, string> = {};
  if (process.env.REQUEST_SERVICE_SECRET) headers["x-request-service-secret"] = process.env.REQUEST_SERVICE_SECRET;
  let uncertain = false;
  for (const url of [firmmark, brochureUrlFor(id)]) {
    try {
      const response = await fetch(url, { method: "HEAD", headers: url === firmmark ? headers : undefined, signal: AbortSignal.timeout(PROBE_TIMEOUT_MS) });
      if (response.ok && /pdf|octet-stream/i.test(response.headers.get("content-type") || "")) return url;
      // A clear "not here" (missing, or not a PDF) is kept; anything else may be a passing fault.
      if (!response.ok && response.status !== 404) uncertain = true;
    } catch {
      // A failed candidate must not skip the remaining brochure URLs.
      uncertain = true;
    }
  }
  if (uncertain) throw new UncertainProbe();
  return null;
}

/** Forgets every brochure answer (tests). */
export const resetBrochureCache = () => brochures.clear();
