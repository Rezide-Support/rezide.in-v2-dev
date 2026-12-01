import { publicCache } from "@/lib/api/cache-headers";
import { ApiError } from "@/lib/api/client";
import { fetchProjectHome } from "@/services/home";
import type { ProjectStatus } from "@/types/models";

const STATUSES: ProjectStatus[] = ["uc", "rtm", "nl"];

/**
 * GET /api/home/projects?city=&status=uc|rtm|nl
 *
 * The Projects home rails (possession, budget, locality counts), loaded from the backend on this
 * server and shared by every visitor for a few minutes (src/services/home.ts).
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const status = params.get("status") as ProjectStatus;
  const city = (params.get("city") ?? "").trim();
  if (!STATUSES.includes(status) || !city || city.length > 100) {
    return Response.json({ message: "Invalid request.", code: "bad_request" }, { status: 400 });
  }
  try {
    return Response.json(await fetchProjectHome(city, status), {
      headers: publicCache(60),
    });
  } catch (error) {
    if (!(error instanceof ApiError)) console.error("GET /api/home/projects failed", error);
    return Response.json({ message: "Project counts are unavailable right now." }, { status: 502 });
  }
}
