import { publicCache } from "@/lib/api/cache-headers";
import { ApiError } from "@/lib/api/client";
import { parsePropertyCriteria } from "@/features/search/criteria";
import { listingFacets } from "@/services/properties";

/**
 * GET /api/properties/facets?<the /properties page's query string>
 *
 * Counted on the server from the city's live listings (the cached listing index).
 */
export async function GET(request: Request) {
  const criteria = parsePropertyCriteria(new URL(request.url).searchParams);
  try {
    return Response.json(await listingFacets(criteria), { headers: publicCache(60) });
  } catch (error) {
    if (!(error instanceof ApiError)) console.error("GET /api/properties/facets failed", error);
    return Response.json({ message: "Couldn't load filter counts. Please try again." }, { status: 502 });
  }
}
