import { ApiError } from "@/lib/api/client";
import { searchLimitResponse } from "@/lib/api/search-guard";
import { getFirmDetail } from "@/services/realtors";

/**
 * GET /api/firms/{id}: one firm with its team and listings. Unknown ids answer 404.
 * No page calls it today, but each call loads the directory, team counts and two listing
 * searches, so each visitor gets a per-minute allowance (performance audit PERF-47).
 */
export async function GET(request: Request, { params }: RouteContext<"/api/firms/[id]">) {
  const limited = searchLimitResponse(request, "firm");
  if (limited) return limited;
  const { id } = await params;
  try {
    return Response.json(await getFirmDetail(id));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return Response.json({ message: error.message }, { status: 404 });
    if (!(error instanceof ApiError)) console.error(`GET /api/firms/${id} failed`, error);
    return Response.json({ message: "Couldn't load this firm. Please try again." }, { status: 502 });
  }
}
