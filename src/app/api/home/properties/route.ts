import { publicCache } from "@/lib/api/cache-headers";
import { ApiError } from "@/lib/api/client";
import { fetchPropertyHome } from "@/services/home";
import type { Intent, PropertyCategory } from "@/types/models";

const INTENTS: Intent[] = ["buy", "rent"];
const CATEGORIES: PropertyCategory[] = ["homes", "offices", "retail", "industrial", "land"];

/**
 * GET /api/home/properties?intent=buy|rent&city=&category=
 *
 * The Properties home rails (locality, budget, type, size counts), loaded from the backend on this
 * server and shared by every visitor for a few minutes (src/services/home.ts).
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const intent = params.get("intent") as Intent;
  const category = (params.get("category") ?? "homes") as PropertyCategory;
  const city = (params.get("city") ?? "").trim();
  if (!INTENTS.includes(intent) || !CATEGORIES.includes(category) || !city || city.length > 100) {
    return Response.json({ message: "Invalid request.", code: "bad_request" }, { status: 400 });
  }
  try {
    return Response.json(await fetchPropertyHome(intent, city, category), {
      headers: publicCache(60),
    });
  } catch (error) {
    if (!(error instanceof ApiError)) console.error("GET /api/home/properties failed", error);
    return Response.json({ message: "Listing counts are unavailable right now." }, { status: 502 });
  }
}
