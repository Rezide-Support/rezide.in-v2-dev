import { selectionValues } from "./building-criteria";

export function localityFilters(params: URLSearchParams, cityId?: string | null) {
  const values = (key: string) => { const selected = selectionValues(params, key); return selected.length ? selected : null; };
  const size = Number(params.get("pageSize") ?? params.get("per")) || 12;
  const subRegions = values("sub_region");
  return {
    page: Math.max(1, Math.floor(Number(params.get("page")) || 1)),
    pageSize: [12, 24, 36, 48].includes(size) ? size : 12,
    body: {
      // Sub-regions are the narrower filter, so they're sent alone, as the Projects tab sends only its
      // narrowest level. The backend matches regions AND sub-regions: a region adds nothing to its own
      // sub-regions, and a sub-region whose region chip was removed would otherwise find nothing.
      regions: subRegions ? null : values("region"),
      sub_regions: subRegions,
      searchQuery: values(params.has("searchQuery") ? "searchQuery" : "q"),
      ...(cityId ? { city: cityId } : {}),
    },
  };
}
