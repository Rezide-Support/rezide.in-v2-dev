"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronDown } from "lucide-react";
import { useMemo, useState } from "react";
import { useFieldControl } from "@/components/common/form-field";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

const SHOWN = 50;

/** City names once each, matching the search, those starting with it first; Mumbai leads the unsearched list. */
export function matchCities(names: string[], search: string) {
  const q = search.trim().toLowerCase();
  const unique = [...new Map(names.map((n) => [n.trim().toLowerCase(), n.trim()])).values()].filter(Boolean);
  const rank = (name: string) => (q ? (name.toLowerCase().startsWith(q) ? 0 : 1) : name.toLowerCase() === "mumbai" ? 0 : 1);
  return unique.filter((n) => n.toLowerCase().includes(q)).sort((a, b) => rank(a) - rank(b)).slice(0, SHOWN);
}

/** Searchable picker over Rezide's city list (/api/cities, loaded when first opened). Use inside a Field. */
export function CityField({ value, onChange, className }: { value: string; onChange: (city: string) => void; className?: string }) {
  const control = useFieldControl();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const cities = useQuery({
    queryKey: ["realtor-site", "cities"],
    enabled: open,
    staleTime: 60 * 60_000,
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/cities", { signal });
      if (!response.ok) throw new Error("Couldn't load cities.");
      const body = (await response.json()) as { data: { name?: string; label?: string }[] };
      return body.data.map((c) => c.name || c.label || "");
    },
  });
  const matches = useMemo(() => matchCities(cities.data ?? [], search), [cities.data, search]);

  return (
    <Popover open={open} onOpenChange={(next) => { setOpen(next); if (next) setSearch(""); }}>
      <PopoverTrigger asChild>
        <button {...control} type="button" className={cn("flex w-full items-center justify-between border border-[#d3d6e0] bg-white px-4 text-left text-sm font-medium", !value && "font-normal text-[#767a88]", className)}>
          <span className="truncate">{value || "Select city"}</span>
          <ChevronDown className="size-4 shrink-0 text-[#6e7180]" aria-hidden />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) gap-0 rounded-[12px] p-0">
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search cities..." aria-label="Search cities" className="h-11 w-full border-b border-[#d3d6e0] px-4 text-sm outline-none" />
        <ul className="max-h-56 overflow-y-auto p-1">
          {matches.map((city) => (
            <li key={city}>
              <button type="button" aria-pressed={city === value} onClick={() => { onChange(city); setOpen(false); }} className={cn("w-full rounded-[8px] px-3 py-2 text-left text-sm hover:bg-rez-cloud", city === value && "font-semibold")}>{city}</button>
            </li>
          ))}
          {!matches.length && (
            <li className="px-3 py-4 text-center text-sm text-[#6e7180]">
              {cities.isError ? <button type="button" className="underline" onClick={() => void cities.refetch()}>Couldn’t load cities. Try again</button> : cities.isPending ? "Loading cities..." : "No cities found"}
            </li>
          )}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
