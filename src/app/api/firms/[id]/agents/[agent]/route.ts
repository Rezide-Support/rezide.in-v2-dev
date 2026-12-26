import { ApiError } from "@/lib/api/client";
import { searchLimitResponse } from "@/lib/api/search-guard";
import { getFirmAgentDetail } from "@/services/realtors";

/**
 * GET /api/firms/{id}/agents/{agent}: an agent's profile. Unknown ids answer 404.
 * No page calls it today, but each call loads the directory, counts and two listing searches,
 * so each visitor gets a per-minute allowance (performance audit PERF-47).
 */
export async function GET(request: Request, { params }: RouteContext<"/api/firms/[id]/agents/[agent]">) {
  const limited = searchLimitResponse(request, "firm-agent");
  if (limited) return limited;
  const { id, agent } = await params;
  try {
    return Response.json(await getFirmAgentDetail(id, agent));
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return Response.json({ message: error.message }, { status: 404 });
    if (!(error instanceof ApiError)) console.error(`GET /api/firms/${id}/agents/${agent} failed`, error);
    return Response.json({ message: "Couldn't load this realtor. Please try again." }, { status: 502 });
  }
}
