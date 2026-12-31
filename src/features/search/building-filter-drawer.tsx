"use client";

import { useState } from "react";
import { useQueries, useQuery } from "@tanstack/react-query";
import { locationQueries } from "@/lib/queries";
import type { GeoPlace } from "@/services/locations";
import { FilterOptionsDropdown } from "@/components/common/filter-options-dropdown";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";

export type BuildingGeography = { region: string[]; sub_region: string[]; locality: string[] };
export function draftGeographyParams(params: URLSearchParams, selection: BuildingGeography) {
  const next = new URLSearchParams(params);
  for (const key of ["region", "sub_region", "locality"] as const) {
    next.delete(key);
    for (const value of selection[key]) next.append(key, value);
  }
  next.set("page", "1");
  return next;
}
const sorted = (values: GeoPlace[]) => [...new Map(values.map(place => [place.id, place])).values()].sort((a, b) => a.name.localeCompare(b.name));

export function BuildingFilterDrawer({ open, onOpenChange, city, selected: appliedSelection, update: applySelection, total, previewRequest, localities = false }: {
  open: boolean; onOpenChange: (open: boolean) => void; city: string;
  selected: BuildingGeography; update: (patch: Partial<BuildingGeography>) => void; total?: number; localities?: boolean;
  previewRequest?: (selection: BuildingGeography) => { url: string; body: object };
}) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [selected, setSelected] = useState<BuildingGeography>(appliedSelection);
  const scope = open ? city : "";
  const [previousScope, setPreviousScope] = useState(scope);
  if (previousScope !== scope) { setPreviousScope(scope); setExpanded({}); setSelected(appliedSelection); }
  const update = (patch: Partial<BuildingGeography>) => setSelected(current => ({ ...current, ...patch }));
  const dirty = JSON.stringify(selected) !== JSON.stringify(appliedSelection);
  const request = open && dirty ? previewRequest?.(selected) : undefined;
  const preview = useQuery({
    queryKey: ["building-filter-preview", request],
    enabled: !!request,
    staleTime: 60_000,
    queryFn: async ({ signal }) => {
      if (!request) throw new Error("Missing filter preview request.");
      const response = await fetch(request.url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(request.body),
        signal,
      });
      if (!response.ok) throw new Error("Couldn't load the result count.");
      const result = await response.json() as { result_count: number };
      return result.result_count;
    },
  });
  const visibleTotal = !dirty ? total : request && !preview.isError ? preview.data : undefined;
  const updating = !!request && preview.isFetching;
  const resultLabel = updating ? "Updating…" : visibleTotal === undefined ? "Show results" : `Show ${visibleTotal} results`;
  const needsGeography = open && Object.values(expanded).some(Boolean);
  const cityId = useQuery({ ...locationQueries.cityId(city), enabled: needsGeography && !!city });
  const regions = useQuery({ ...locationQueries.regions(cityId.data ?? ""), enabled: needsGeography && (!city || cityId.isSuccess) });
  // Resolve URL names to internal IDs. When only a child is present, search the city's tree.
  const optionValue = (option: GeoPlace) => localities ? option.id : option.name;
  const regionParents = (regions.data ?? []).filter(option => selected.region.length ? selected.region.includes(optionValue(option)) : selected.sub_region.length || selected.locality.length);
  const subQueries = useQueries({ queries: regionParents.map(parent => ({ ...locationQueries.subRegions(parent.id), enabled: open && !!(expanded.sub_region || expanded.locality) })) });
  const subRegions = sorted(subQueries.flatMap(query => query.data ?? []));
  const localityParents = localities ? [] : subRegions.filter(option => selected.sub_region.length ? selected.sub_region.includes(option.name) : selected.locality.length);
  const localityQueries = useQueries({ queries: localityParents.map(parent => ({ ...locationQueries.localities(parent.id), enabled: open && !!expanded.locality })) });
  const localityOptions = sorted(localityQueries.flatMap(query => query.data ?? []));
  const toggle = (key: keyof BuildingGeography, name: string) => {
    const values = selected[key].includes(name) ? selected[key].filter(value => value !== name) : [...selected[key], name];
    update({ [key]: values, ...(key === "region" ? { sub_region: [], locality: [] } : key === "sub_region" ? { locality: [] } : {}) });
  };
  const groups = [
    { key: "region" as const, title: "Region", options: regions.data ?? [], loading: cityId.isFetching || regions.isFetching, failed: cityId.isError || regions.isError, retry: () => { void cityId.refetch(); void regions.refetch(); }, hint: "No regions available for this city." },
    { key: "sub_region" as const, title: "Sub-region", options: subRegions, loading: cityId.isFetching || regions.isFetching || subQueries.some(query => query.isFetching), failed: cityId.isError || regions.isError || subQueries.some(query => query.isError), retry: () => { if (cityId.isError) void cityId.refetch(); else if (regions.isError) void regions.refetch(); else subQueries.forEach(query => void query.refetch()); }, hint: "Select a region to load sub-regions." },
    { key: "locality" as const, title: "Locality", options: localityOptions, loading: cityId.isFetching || regions.isFetching || subQueries.some(query => query.isFetching) || localityQueries.some(query => query.isFetching), failed: cityId.isError || regions.isError || subQueries.some(query => query.isError) || localityQueries.some(query => query.isError), retry: () => { if (cityId.isError) void cityId.refetch(); else if (regions.isError) void regions.refetch(); else if (subQueries.some(query => query.isError)) subQueries.forEach(query => void query.refetch()); else localityQueries.forEach(query => void query.refetch()); }, hint: "Select a sub-region to load localities." },
  ];
  return <Sheet open={open} onOpenChange={onOpenChange}>
    <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-[400px]!">
      <SheetHeader className="border-b border-rez-smoke px-7 py-7">
        <span className="eyebrow text-rez-graphite">{localities ? "Locality filters" : "Project filters"}</span>
        <SheetTitle className="text-2xl font-semibold">{localities ? "Localities" : "Projects"} in {city}</SheetTitle>
        <SheetDescription className="sr-only">Choose filters, then select Show results to apply them. Closing discards changes.</SheetDescription>
      </SheetHeader>
      <div className="min-h-0 flex-1 overflow-y-auto px-7 pb-6">
        {groups.filter(group => !localities || group.key !== "locality").map(group => <div key={group.key} className="border-b border-rez-smoke py-3">
          <FilterOptionsDropdown label={group.title} selected={selected[group.key]} options={sorted(group.options).map(option => ({ value: optionValue(option), label: option.name }))} onToggle={value => toggle(group.key, value)} onOpenChange={value => setExpanded(current => ({ ...current, [group.key]: value }))} loading={group.loading} failed={group.failed} onRetry={group.retry} empty={group.hint} />
        </div>)}

      </div>
      <SheetFooter className="flex-row items-center justify-between border-t border-rez-smoke px-7 py-5">
        <Button variant="secondary" onClick={() => update({ region: [], sub_region: [], locality: [] })}>Reset</Button>
        <Button aria-busy={updating} onClick={() => { if (dirty) applySelection(selected); onOpenChange(false); }}>{resultLabel}</Button>
      </SheetFooter>
    </SheetContent>
  </Sheet>;
}
