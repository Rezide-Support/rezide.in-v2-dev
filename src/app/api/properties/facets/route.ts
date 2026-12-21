import { publicCache } from "@/lib/api/cache-headers";
import { ApiError } from "@/lib/api/client";
import { ProxyError } from "@/lib/api/proxy-error";
import { guardSearch } from "@/lib/api/search-guard";
import { parsePropertyCriteria } from "@/features/search/criteria";
import { listingFacets } from "@/services/properties";

/**
 * GET /api/properties/facets?<the /properties page's query string>
 *
 * Counted on the server from the city's live listings (the cached listing index). No page calls
 * it, but it is public and counting is CPU-heavy, so each visitor gets a per-minute allowance
 * of its own (performance audit PERF-01).
 */
export async function GET(request: Request) {
  try {
    guardSearch(request, Date.now(), "facets");
  } catch (error) {
    if (error instanceof ProxyError) return Response.json({ message: error.message }, { status: error.status });
    throw error;
  }
  const criteria = parsePropertyCriteria(new URL(request.url).searchParams);
  try {
    return Response.json(await listingFacets(criteria), { headers: publicCache(60) });
  } catch (error) {
    if (!(error instanceof ApiError)) console.error("GET /api/properties/facets failed", error);
    return Response.json({ message: "Couldn't load filter counts. Please try again." }, { status: 502 });
  }
}
