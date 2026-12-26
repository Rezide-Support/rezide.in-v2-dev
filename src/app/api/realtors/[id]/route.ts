import { ApiError } from "@/lib/api/client";
import { getRealtorColleagues, getRealtorDetail } from "@/services/realtors";

/**
 * GET /api/realtors/{id}: one realtor, by the backend's id. Unknown ids answer 404.
 * `?only=others` answers `{ others }`, the "Other agents" alone, without the realtor's listings
 * (two backend searches the agent page never shows; performance audit PERF-33).
 */
export async function GET(request: Request, { params }: RouteContext<"/api/realtors/[id]">) {
  const { id } = await params;
  try {
    if (new URL(request.url).searchParams.get("only") === "others") return Response.json({ others: await getRealtorColleagues(id) });
    return Response.json(await getRealtorDetail(id));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return Response.json({ message: error.message }, { status: 404 });
    if (!(error instanceof ApiError)) console.error(`GET /api/realtors/${id} failed`, error);
    return Response.json({ message: "Couldn't load this realtor. Please try again." }, { status: 502 });
  }
}
