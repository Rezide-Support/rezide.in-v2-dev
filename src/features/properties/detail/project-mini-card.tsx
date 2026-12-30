"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { projectPath } from "@/lib/project-url";
import { propertySearchHref } from "@/features/search/criteria";
import { AVAILABLE_LISTING_STATUS_ID } from "@/features/search/sale-filter-options";
import type { Project, ProjectConfiguration } from "@/types/models";
import { SaveIconButton } from "./save-actions";
import { PropertyCardImageCarousel } from "../property-card-image-carousel";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

function formatPopupPrice(amount: number) {
  if (amount >= 10_000_000) return `₹${(amount / 10_000_000).toFixed(2)} Cr.`;
  if (amount >= 100_000) return `₹${(amount / 100_000).toFixed(2)}L`;
  if (amount >= 10_000) return `₹${amount / 1_000}K`;
  return `₹${amount}`;
}

function formatPopupPriceRange(min?: number, max?: number) {
  if (!min || !max) return "NA";
  return `${formatPopupPrice(min)} - ${formatPopupPrice(max)}`;
}

/** v1 right-column project card on a property page. */
export function ProjectMiniCard({ project: p, stock }: { project: Project; stock?: { sale: number; rent: number } }) {
  const [failedLogo, setFailedLogo] = useState<string>();
  const [priceOpen, setPriceOpen] = useState(false);
  const ranges = useQuery({
    queryKey: ["building-price-range", p.id],
    enabled: priceOpen,
    staleTime: 60_000,
    queryFn: async ({ signal }): Promise<ProjectConfiguration[]> => {
      const response = await fetch(`/api/projects/price-range?id=${encodeURIComponent(p.id)}`, { signal });
      if (!response.ok) throw new Error("Couldn't load price ranges.");
      const result = await response.json();
      return result.data.price_range;
    },
  });
  return (
    <article className="group relative overflow-hidden rounded-xl border border-rez-smoke bg-white shadow-rez-sm">
      <div className="relative aspect-[4/3] bg-rez-cloud">
        <PropertyCardImageCarousel key={p.id} images={p.images} maxImages={5} label={p.name} href={`/projects/${p.id}`} />
        <div className="absolute top-2 right-2 z-10 flex gap-1.5 [&_button]:size-8 [&_button]:bg-white/90 [&_button]:hover:bg-white">
          <SaveIconButton list="shortlist" kind="project" id={p.id} title={p.name} />
          <SaveIconButton list="compare" kind="project" id={p.id} title={p.name} />
        </div>
      </div>
      <div className="flex flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[max(12px,calc(17px*var(--property-type-scale,1)))] leading-tight font-semibold">
              <Link href={projectPath(p)} className="hover:underline">
                {p.name}
              </Link>
            </h2>
            <p className="truncate text-[13px] text-rez-graphite">
              {p.locality}, {p.city}
            </p>
          </div>
          <span className="relative flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-rez-smoke bg-white text-[11px] font-bold">
            {p.logo && failedLogo !== p.logo ? <Image src={p.logo} alt={`${p.name} logo`} fill sizes="40px" className="object-contain p-1" onError={() => setFailedLogo(p.logo)} /> : <span aria-hidden>{p.developer
              .split(/\s+/)
              .map((w) => w[0])
              .slice(0, 2)
              .join("")}</span>}
          </span>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs text-rez-graphite">
          <Link href={propertySearchHref({ city: p.city, intent: "rent", q: p.name, availability: [AVAILABLE_LISTING_STATUS_ID], view: "list" })} target="_blank" rel="noopener noreferrer" prefetch={false} className="flex cursor-pointer gap-1 no-underline hover:no-underline">
            <span>Available rent</span>
            <span className="font-semibold text-[#0000ff]">{stock?.rent ?? 0}</span>
          </Link>
          <Link href={propertySearchHref({ city: p.city, intent: "buy", q: p.name, availability: [AVAILABLE_LISTING_STATUS_ID], view: "list" })} target="_blank" rel="noopener noreferrer" prefetch={false} className="flex cursor-pointer gap-1 no-underline hover:no-underline">
            <span>Available sale</span>
            <span className="font-semibold text-[#0000ff]">{stock?.sale ?? 0}</span>
          </Link>
        </div>
        <Dialog open={priceOpen} onOpenChange={setPriceOpen}>
          <DialogTrigger asChild>
            <button type="button" className="self-start text-left text-[13px] text-rez-graphite no-underline hover:text-[#0000ff] hover:no-underline">Price Range</button>
          </DialogTrigger>
          <DialogContent className="w-[calc(100%-32px)] rounded-[24px] bg-white p-6 sm:max-w-[760px]">
            <DialogHeader>
              <DialogTitle className="text-center text-xl font-semibold">Price Range</DialogTitle>
              <DialogDescription className="sr-only">Configuration, area and rental and sale prices for {p.name}.</DialogDescription>
            </DialogHeader>
            {ranges.isPending ? <p role="status" className="py-4 text-center text-sm">Loading price ranges...</p> : ranges.isError ? <p role="alert" className="py-4 text-center text-sm">Couldn&apos;t load price ranges. <button className="underline" onClick={() => void ranges.refetch()}>Retry</button></p> : ranges.data?.length ? <div className="overflow-x-auto rounded-lg border border-rez-smoke">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-[#f8f8fa] text-rez-graphite"><tr>
                  {["Configuration", "Area (sqft)", "Rental Price", "Sale Price"].map(label => <th key={label} className="whitespace-nowrap px-3 py-3 font-semibold">{label}</th>)}
                </tr></thead>
                <tbody>{ranges.data.map((row, index) => <tr key={`${row.bhk}-${index}`} className="border-t border-rez-smoke">
                  <td className="px-3 py-3">{row.bhk || "NA"}</td>
                  <td className="whitespace-nowrap px-3 py-3">{row.areaMin != null && row.areaMax != null ? `${row.areaMin} - ${row.areaMax}` : "NA"}</td>
                  <td className="whitespace-nowrap px-3 py-3">{formatPopupPriceRange(row.rentMin, row.rentMax)}</td>
                  <td className="whitespace-nowrap px-3 py-3">{formatPopupPriceRange(row.saleMin, row.saleMax)}</td>
                </tr>)}</tbody>
              </table>
            </div> : <p className="py-4 text-center text-sm text-rez-graphite">Price range details are not available.</p>}
          </DialogContent>
        </Dialog>
      </div>
    </article>
  );
}
