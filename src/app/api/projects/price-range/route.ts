import { publicCache } from "@/lib/api/cache-headers";
import { api } from "@/lib/api/client";
import { BACKEND_ID_PATTERN } from "@/lib/ids";
import { toConfigurationPlans, type BackendProjectDetail } from "@/services/project-mapper";
import { pickerSearches } from "@/services/projects";

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!BACKEND_ID_PATTERN.test(id)) return Response.json({ message: "Invalid project." }, { status: 400 });
  try {
    // Shared by every visitor for 10 minutes (it was read from the backend on every popup open).
    const priceRange = await pickerSearches.get(`price-range|${id}`, 10 * 60_000, async () => {
      const response = await api.get<{ data?: { price_range?: NonNullable<BackendProjectDetail["project"]>["price_range"] } }>("/inventory/project/price-range", { params: { id } });
      const rows = response.data.data?.price_range ?? [];
      const area = (value: string | number | undefined) => value == null || String(value).trim() === "" || !Number.isFinite(Number(value)) ? undefined : Number(value);
      return rows.flatMap(row => toConfigurationPlans({ price_range: [row] }).map(plan => ({
        ...plan,
        areaMin: area(row.minArea_search),
        areaMax: area(row.maxArea_search),
      })));
    });
    return Response.json({ data: { price_range: priceRange } }, { headers: publicCache(600) });
  } catch {
    return Response.json({ message: "Couldn't load price ranges. Please try again." }, { status: 502 });
  }
}
