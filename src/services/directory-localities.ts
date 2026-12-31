import { api } from "@/lib/api/client";
import { localityRowSlug } from "@/lib/locality-url";
import { cdnImage } from "./property-mapper";
import { usesFrontendService } from "./frontend-service";
import { countPropertyListings } from "./properties";
import { defaultPropertyCriteria } from "@/features/search/criteria";
import { AVAILABLE_LISTING_STATUS_ID } from "@/features/search/sale-filter-options";

/** `slug`: the words of the locality's SEO URL (src/lib/locality-url.ts), made from its list row. */
export type LocalityCardData = { id: string; slug: string; name: string; images: string[]; rentalCount: number; saleCount: number };
export type LocalityDirectoryPage = { data: LocalityCardData[]; result_count: number };
export type LocalityDirectoryFilters = { regions: string[] | null; sub_regions: string[] | null; searchQuery: string[] | null; city?: string };
type LocalityRow = {
  _id?: string;
  // The list names the sub-region and city ({ name }), which the SEO URL is made from.
  general_information?: { locality_name?: string; sub_region?: unknown; city?: unknown };
  media?: { images?: { url?: string }[] };
  total_listing_rental_count?: number | string | null;
  total_listing_sale_count?: number | string | null;
};

/** One filtered page, with available counts scoped to the same search as the card links. */
export async function searchLocalityDirectory(body: LocalityDirectoryFilters, page = 1, pageSize = 12, countCity = ""): Promise<LocalityDirectoryPage> {
  const { data } = await api.post<{ data?: LocalityRow[]; result_count?: number | string }>("/Repository/Locality/filter", body, { params: { page, pageSize } });
  const count = (value: unknown) => Math.max(0, Number(value) || 0);
  const items = (data.data ?? []).map(row => ({
      id: row._id ?? "", slug: localityRowSlug(row), name: row.general_information?.locality_name?.trim() ?? "",
      images: (row.media?.images ?? []).slice(0, 5).flatMap(image => image.url?.trim() ? [cdnImage(image.url.trim())] : []),
      rentalCount: count(row.total_listing_rental_count), saleCount: count(row.total_listing_sale_count),
  }));
  if (countCity && usesFrontendService("listings")) {
    for (let offset = 0; offset < items.length; offset += 3) {
      await Promise.all(items.slice(offset, offset + 3).map(async item => {
        if (!item.name) return;
        const criteria = defaultPropertyCriteria({
          city: countCity,
          category: "homes",
          localities: [item.name],
          availability: [AVAILABLE_LISTING_STATUS_ID],
        });
        [item.rentalCount, item.saleCount] = await Promise.all([
          countPropertyListings({ ...criteria, intent: "rent" }),
          countPropertyListings({ ...criteria, intent: "buy" }),
        ]);
      }));
    }
  }
  return { data: items, result_count: count(data.result_count) };
}
