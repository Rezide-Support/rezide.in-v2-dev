import { publicCache } from "@/lib/api/cache-headers";
import { ApiError } from "@/lib/api/client";
import { ProxyError } from "@/lib/api/proxy-error";
import { guardSearch } from "@/lib/api/search-guard";
import { parsePropertyCriteria } from "@/features/search/criteria";
import { parseMapArea } from "@/features/search/match";
import { MAP_PAGE_SIZE } from "@/lib/constants";
import { searchListings, searchListingsInArea } from "@/services/properties";

/**
 * GET /api/properties?<the /properties page's query string>
 *
 * Listing search for the browser. Calls the Rezide backend on the server and
 * returns listings in the UI's shape, so withheld prices and the backend's
 * internal fields never reach the browser (as rezide.in's /api/listings does).
 * The query is read with the page's own parser, so it is validated the same way.
 * `bbox=west,south,east,north` keeps the listings in that part of the map (the map view's list), and
 * `cityBoundary=<city>` or `polygon=lng,lat;…` keeps them inside the map's active boundary.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const area = parseMapArea(searchParams.get("bbox"));
  // The map list reads the whole city index, so each visitor gets a per-minute allowance of its own
  // (performance audit PERF-02). A plain search (no bbox) isn't limited, as before.
  if (area) {
    try {
      guardSearch(request, Date.now(), "map-list");
    } catch (error) {
      if (error instanceof ProxyError) return Response.json({ message: error.message }, { status: error.status });
      throw error;
    }
  }
  const focus = searchParams.get("focus") || undefined;
  if (focus && (focus.length > 2000 || !/^[a-zA-Z0-9_.:-]+(?:>[a-zA-Z0-9_.:-]+)*$/.test(focus))) return Response.json({ message: "Invalid map focus." }, { status: 400 });
  const mapZoom = searchParams.has("mapZoom") ? Number(searchParams.get("mapZoom")) : undefined;
  if (mapZoom !== undefined && (!Number.isInteger(mapZoom) || mapZoom < 0 || mapZoom > 18)) return Response.json({ message: "Invalid map zoom." }, { status: 400 });
  // The map's active area (city boundary or drawn shape), passed on to the Spatial Search service, which validates it fully.
  const cityBoundary = searchParams.get("cityBoundary")?.trim() || undefined;
  if (cityBoundary && (cityBoundary.length > 80 || !/^[\p{L}\p{M} .'()-]{2,}$/u.test(cityBoundary))) return Response.json({ message: "Invalid city boundary." }, { status: 400 });
  const polygon = searchParams.get("polygon")?.trim() || undefined;
  if (polygon && (polygon.length > 12_000 || !/^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?(?:;-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?){2,}$/.test(polygon))) return Response.json({ message: "Invalid map area." }, { status: 400 });
  const parsed = parsePropertyCriteria(searchParams);
  // The map view's list loads MAP_PAGE_SIZE at a time; the page's own sizes (9, 18…) stay as they are.
  const criteria = area && Number(searchParams.get("per")) === MAP_PAGE_SIZE ? { ...parsed, perPage: MAP_PAGE_SIZE } : parsed;
  // No full-city listing download here: a plain search needs one page from the backend.
  // The city index loads only when a feature needs it (area sort, map list, drawer localities).
  try {
    return Response.json(await (area ? searchListingsInArea(criteria, area, focus, mapZoom, { cityBoundary, polygon }) : searchListings(criteria)), { headers: publicCache(60) });
  } catch (error) {
    if (!(error instanceof ApiError)) console.error("GET /api/properties failed", error);
    // 503: the map list is busy or rate limited (src/services/map-search.ts), so the browser can retry.
    const status = error instanceof ApiError && [400, 404, 422, 503].includes(error.status) ? error.status : 502;
    const message = "Couldn't load listings. Please try again.";
    return Response.json({ message }, { status });
  }
}
