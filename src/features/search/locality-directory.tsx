"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pagination } from "@/components/common/pagination";
import { Button } from "@/components/ui/button";
import { SearchSelect } from "@/components/common/search-select";
import { RemovableChip } from "@/components/common/chip";
import { EmptyState, ErrorState } from "@/components/common/feedback";
import { DEFAULT_CITY } from "@/lib/constants";
import { pluralize } from "@/lib/format";
import type { SearchSuggestion } from "@/services/locations";
import { locationQueries } from "@/lib/queries";
import { usePreferencesStore } from "@/stores/preferences";
import type { LocalityDirectoryPage } from "@/services/directory-localities";
import { selectionValues } from "./building-criteria";
import { BuildingFilterDrawer, draftGeographyParams, type BuildingGeography } from "./building-filter-drawer";
import { DirectoryToolbar } from "./directory-toolbar";
import { localityFilters } from "./locality-criteria";
import { LocalityDirectoryCard } from "./locality-directory-card";
import { proxySuggestionsQuery } from "./use-search-suggestions";
import { MatchingTerms, SearchTermChips } from "./search-term-chips";
import { addSearchTerm, searchTerms } from "./search-terms";

/** The toolbar's typeahead starts at 3 letters; shorter text can't name an area it suggested. */
const SUGGESTION_MIN_LENGTH = 3;

const grid = "grid grid-cols-1 gap-[12px] md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";

export function LocalityDirectory() {
  const searchParams = useSearchParams();
  const params = new URLSearchParams(searchParams.toString());
  const city = params.get("city") || DEFAULT_CITY;
  const intent = params.get("intent") === "rent" ? "rent" : "buy";
  const terms = searchTerms(params);
  const appliedSearch = terms.join(",");
  const [search, setSearch] = useState("");
  const [previousSearch, setPreviousSearch] = useState(appliedSearch);
  if (previousSearch !== appliedSearch) { setPreviousSearch(appliedSearch); setSearch(""); }
  const [drawerOpen, setDrawerOpen] = useState(false);
  const setCity = usePreferencesStore(state => state.setCity);
  useEffect(() => { setCity(city); }, [city, setCity]);
  // The shared master/ID cache avoids a separate city lookup on every filter change.
  const cityId = useQuery({ ...locationQueries.cityId(city), enabled: !!city });
  const filters = localityFilters(params, cityId.data);
  const selected: BuildingGeography = { region: selectionValues(params, "region"), sub_region: selectionValues(params, "sub_region"), locality: [] };
  const filterCount = selected.region.length + selected.sub_region.length;
  const hasCriteria = filterCount > 0 || appliedSearch !== "";
  const queryClient = useQueryClient();
  const regions = useQuery({ ...locationQueries.regions(cityId.data ?? ""), enabled: !!cityId.data && filterCount > 0 });
  // Sub-region chip names come from every region: a sub-region keeps its chip after its region's is removed.
  const subQueries = useQueries({ queries: selected.sub_region.length ? (regions.data ?? []).map(region => locationQueries.subRegions(region.id)) : [] });
  const labels = new Map([...(regions.data ?? []), ...subQueries.flatMap(query => query.data ?? [])].map(place => [place.id, place.name]));
  const update = (patch: Record<string, string | string[] | number | undefined>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(patch)) {
      next.delete(key);
      if (value !== undefined && value !== "" && (!Array.isArray(value) || value.length)) next.set(key, Array.isArray(value) ? value.join(",") : String(value));
    }
    if (!("page" in patch)) next.set("page", "1");
    window.history.pushState(null, "", `/properties?${next}`);
  };
  const results = useQuery({
    queryKey: ["locality-directory", city, filters], enabled: cityId.isSuccess, staleTime: 60_000,
    queryFn: async ({ signal }): Promise<LocalityDirectoryPage> => {
      const response = await fetch(`/api/localities?page=${filters.page}&pageSize=${filters.pageSize}&countCity=${encodeURIComponent(city)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(filters.body), signal });
      if (!response.ok) throw new Error("Couldn't load localities.");
      return response.json();
    },
  });
  const total = results.data?.result_count ?? 0;
  const loading = cityId.isPending || results.isPending;
  const failed = cityId.isError || results.isError;
  const leaveLocalities = (view: string) => {
    if (view === "loc") return;
    // Locality filters are IDs (the Projects view uses names), and the search belongs to Location too.
    update({ view, region: undefined, sub_region: undefined, locality: undefined, pageSize: undefined, searchQuery: undefined, q: undefined });
  };
  const clearAll = () => update({ searchQuery: undefined, q: undefined, region: undefined, sub_region: undefined });
  // Areas (sub-regions) filter by id: the backend's locality search only matches exact locality names.
  const applyArea = (id: string) => update({ sub_region: [...new Set([...selected.sub_region, id])], searchQuery: undefined, q: undefined });
  const searchFor = async (value: string, suggestion?: SearchSuggestion) => {
    const query = value.trim();
    if (!query) return;
    if (suggestion?.kind === "subRegion" && suggestion.id) { setSearch(""); return applyArea(suggestion.id); }
    // Typed text that names an area (any letter case) applies it as well. The typeahead has
    // usually loaded this list already, so it comes from the cache.
    if (!suggestion && query.length >= SUGGESTION_MIN_LENGTH) {
      const found = await queryClient.fetchQuery(proxySuggestionsQuery(query, city, "all")).catch(() => [] as SearchSuggestion[]);
      const area = found.find(s => s.kind === "subRegion" && s.id && s.name.trim().toLowerCase() === query.toLowerCase());
      if (area) { setSearch(""); return applyArea(area.id); }
    }
    // Any other search adds a term, as many as the user likes.
    const { terms: next, status } = addSearchTerm(terms, query);
    setSearch("");
    if (status === "added") update({ searchQuery: next, q: undefined });
  };
  const removeTerm = (term: string) => update({ searchQuery: terms.filter(t => t !== term), q: undefined });
  return <div className="property-page property-directory min-w-0 flex-1 bg-white px-4 pt-5 pb-24 md:px-8 short:pt-3">
    <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-[18px] sm:gap-[clamp(12px,0.8vw,18px)] short:gap-2.5">
      <DirectoryToolbar city={city} intent={intent} category={params.get("type") || "homes"} view="loc" search={search} setSearch={setSearch} searchFor={searchFor} filterCount={filterCount} openFilters={() => setDrawerOpen(true)} changeView={leaveLocalities} changeIntent={intent => update({ intent })} changeCategory={type => update({ type })} />
      {hasCriteria && <div className="flex flex-wrap items-center gap-2 [--spacing:0.25rem] [--text-sm:0.875rem]"><SearchTermChips terms={terms} onRemove={removeTerm} />{(["region", "sub_region"] as const).flatMap(key => selected[key].map(id => <RemovableChip size="sm" key={`${key}:${id}`} label={labels.get(id) ?? (key === "region" ? "Region" : "Sub-region")} onRemove={() => update({ [key]: selected[key].filter(value => value !== id) })}>{labels.get(id) ?? (key === "region" ? "Region" : "Sub-region")}</RemovableChip>))}<Button variant="link" className="text-[11px]" onClick={clearAll}>Clear all</Button></div>}
      <div className="flex min-w-0 flex-col gap-3 border-t border-rez-smoke pt-3 lg:flex-row lg:items-center lg:justify-between [&>p]:text-sm">
        <p aria-live="polite">{failed ? "Couldn't load localities." : loading ? "Loading localities..." : total ? <>Showing <b className="text-black">{(filters.page - 1) * filters.pageSize + 1} – {Math.min(filters.page * filters.pageSize, total)}</b> of <b className="text-black">{total}</b> localities</> : "No localities found"}</p>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] gap-3 sm:flex sm:items-center sm:gap-4">
          <label className="flex min-w-0 flex-col gap-1.5 text-xs font-medium text-rez-graphite sm:flex-row sm:items-center sm:gap-2.5 sm:text-sm">
            Per page
            <SearchSelect size="sm" aria-label="Results per page" value={filters.pageSize} onValueChange={value => update({ pageSize: Number(value) })} className="w-full min-w-0 justify-between gap-2 px-3 sm:w-auto sm:min-w-20">
              {[12, 24, 36, 48].map(size => <option key={size} value={size}>{size}</option>)}
            </SearchSelect>
          </label>
        </div>
      </div>
      {failed ? <ErrorState message="Couldn't load localities. Please try again." onRetry={() => { if (cityId.isError) void cityId.refetch(); else void results.refetch(); }} /> : loading ? <div className={grid} aria-label="Loading localities">{Array.from({ length: 12 }, (_, index) => <div key={index} className="h-[220px] animate-pulse rounded-xl bg-rez-cloud" />)}</div> : results.data?.data.length ? <ul className={grid}>{results.data.data.map((locality, index) => <li key={locality.id} className="min-w-0"><LocalityDirectoryCard locality={locality} city={city} priority={index < 4} /></li>)}</ul> : <EmptyState title="No localities match your search." action={hasCriteria ? <Button variant="secondary" onClick={clearAll}>Clear search and filters</Button> : undefined}>
        <p>
          We searched localities in <b className="text-black">{city}</b>
          <MatchingTerms terms={terms} />
          {filterCount ? ` with ${pluralize(filterCount, "filter")}` : ""}. Search an exact locality name, or pick an area from the suggestions to see its localities.
        </p>
      </EmptyState>}
      {!failed && !loading && <Pagination page={filters.page} pageCount={Math.max(1, Math.ceil(total / filters.pageSize))} onChange={page => { update({ page }); window.scrollTo({ top: 0, behavior: "smooth" }); }} />}
    </div>
    <BuildingFilterDrawer localities open={drawerOpen} onOpenChange={setDrawerOpen} city={city} selected={selected} update={update} total={results.isSuccess ? total : undefined} previewRequest={selection => ({
      url: "/api/localities?page=1&pageSize=12",
      body: localityFilters(draftGeographyParams(params, selection), cityId.data).body,
    })} />
  </div>;
}
