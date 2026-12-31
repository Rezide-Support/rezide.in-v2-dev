import { api } from "@/lib/api/client";
import { toProject, type BackendProjectRow } from "./project-mapper";
import type { Project } from "@/types/models";
import { usesFrontendService } from "./frontend-service";
import { countPropertyListings } from "./properties";
import { defaultPropertyCriteria } from "@/features/search/criteria";
import { AVAILABLE_LISTING_STATUS_ID } from "@/features/search/sale-filter-options";

export type BuildingProject = { project: Project; rentalCount: number; saleCount: number };
export type BuildingPage = { data: BuildingProject[]; result_count: number };
export type BuildingRequest = {
  page: number; pageSize: number; city?: string[];
  project_names_localities_subRegions: string[];
  listingExist: "exist"; sortBy: "listingExist";
};

/** Map public list fields only. Never hydrate each card through the detail API. */
export async function searchBuildingProjects(body: BuildingRequest, { countOnly = false } = {}): Promise<BuildingPage> {
  const { data } = await api.post<{ data?: (BackendProjectRow & { rental_count?: number | string; sale_count?: number | string })[]; result_count?: number }>("/Inventory/project/filter/new", body);
  const count = (value: unknown) => Math.max(0, Number(value) || 0);
  if (countOnly) return { data: [], result_count: count(data.result_count) };
  const items = (data.data ?? []).map(row => ({
      project: { ...toProject(row, body.city?.[0] ?? ""), subRegion: row.sub_region?.trim() },
      rentalCount: count(row.rental_count), saleCount: count(row.sale_count),
    }));
  if (usesFrontendService("listings")) {
    // Match each count link's listing search exactly. Limit to six concurrent
    // count requests; countPropertyListings shares them for 60 seconds.
    for (let offset = 0; offset < items.length; offset += 3) {
      await Promise.all(items.slice(offset, offset + 3).map(async item => {
        const criteria = defaultPropertyCriteria({
          city: item.project.city,
          category: "homes",
          q: item.project.name,
          availability: [AVAILABLE_LISTING_STATUS_ID],
        });
        [item.rentalCount, item.saleCount] = await Promise.all([
          countPropertyListings({ ...criteria, intent: "rent" }),
          countPropertyListings({ ...criteria, intent: "buy" }),
        ]);
      }));
    }
  }
  return {
    data: items,
    result_count: count(data.result_count),
  };
}
