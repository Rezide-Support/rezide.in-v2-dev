import { countsRoute } from "@/lib/api/realtor-proxy";
import { searchLimitResponse } from "@/lib/api/search-guard";

/** POST /api/listings/all?firm_id=: a firm's sale and rent listing counts, with a per-minute allowance per visitor (performance audit PERF-47). */
export async function POST(request: Request) {
  return searchLimitResponse(request, "listing-counts") ?? countsRoute(request);
}
