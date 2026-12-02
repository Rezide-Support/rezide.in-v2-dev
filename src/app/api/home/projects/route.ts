import { publicCache } from "@/lib/api/cache-headers";
import { ApiError } from "@/lib/api/client";
import { PROJECT_RAILS, fetchProjectRail, type ProjectRail } from "@/services/home";
import type { ProjectStatus } from "@/types/models";

const STATUSES: ProjectStatus[] = ["uc", "rtm", "nl"];

/**
 * GET /api/home/projects?city=&status=uc|rtm|nl&rail=year|budget|loc
 *
 * One Projects home tab (possession, budget or locality counts), and only that tab: each tab is
 * asked for when it is opened. Loaded from the backend on this server and shared by every visitor
 * for a few minutes (src/services/home.ts).
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const status = params.get("status") as ProjectStatus;
  const rail = params.get("rail") as ProjectRail;
  const city = (params.get("city") ?? "").trim();
  if (!STATUSES.includes(status) || !PROJECT_RAILS.includes(rail) || !city || city.length > 100) {
    return Response.json({ message: "Invalid request.", code: "bad_request" }, { status: 400 });
  }
  try {
    return Response.json(await fetchProjectRail(city, status, rail), {
      headers: publicCache(60),
    });
  } catch (error) {
    if (!(error instanceof ApiError)) console.error("GET /api/home/projects failed", error);
    return Response.json({ message: "Project counts are unavailable right now." }, { status: 502 });
  }
}
