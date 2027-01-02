"use client";

import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import Image from "next/image";
import type { Property } from "@/types/models";
import { localityCategories, localityDirectionsUrl, validCoordinates, type LocalityLandmark } from "@/lib/listing-locality";
import { useNearViewport } from "@/lib/use-near-viewport";

/** The same box LocalityMap shows while Google Maps loads, so nothing moves when the map arrives. */
const mapPlaceholder = <div role="status" className="grid h-[300px] place-items-center rounded-lg bg-gray-100 text-sm">Loading map…</div>;
/**
 * Google Maps' React library is loaded with the map, not with the listing page (performance audit PERF-37).
 * On phones and tablets the Locality section sits far down the page, and many visitors never reach it.
 */
const LocalityMap = dynamic(() => import("./locality-map").then((m) => m.LocalityMap), { ssr: false, loading: () => mapPlaceholder });

const emptyLandmarks: LocalityLandmark[] = [];
type ListingLocalityData = { name: string; coords?: Property["coords"]; projectId?: string };

function usableCoordinates(coords?: Property["coords"]) {
  if (!coords || !validCoordinates(...coords) || coords[0] === 0 && coords[1] === 0) return undefined;
  return coords;
}

function listingLocalityData(property: Property): ListingLocalityData | null {
  const projectId = /^[a-f0-9]{24}$/i.test(property.projectId ?? "") ? property.projectId : undefined;
  if (!projectId) return null;
  const projectLocality = property.projectHidden ? undefined : property.projectLocality;
  const name = [projectLocality?.name, property.localityName]
    .map(value => value?.trim())
    .find(value => value && !/^(?:n\/?a|-)$/i.test(value));
  if (!name) return null;
  return {
    name,
    coords: usableCoordinates(projectLocality?.coords) ?? usableCoordinates(property.coords),
    projectId,
  };
}

async function read<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  if (!response.ok) throw new Error("Unable to load locality information");
  return response.json();
}
export function hasListingLocality(property: Property) {
  return listingLocalityData(property) !== null;
}
export function ListingLocality({ property }: { property: Property }) {
  const locality = listingLocalityData(property);
  if (!locality) return null;
  return <LocalityContent locality={locality} key={property.id} />;
}
function LocalityContent({ locality }: { locality: ListingLocalityData }) {
  const [category, setCategory] = useState<string>("school");
  const [selected, setSelected] = useState<LocalityLandmark | null>(null);
  const map = useRef<HTMLDivElement>(null);
  const section = useRef<HTMLDivElement>(null);
  // The photo, the landmarks and the map load once the section is about to be seen, not with the page
  // (performance audit PERF-37). Until then the same loading states show as while they load.
  const near = useNearViewport(section);
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(scrollTimer.current), []);
  const preview = useQuery({ queryKey: ["listing-locality-preview", locality.name], enabled: near, queryFn: () => read<{ id?: string; image?: string } | null>("/api/localities?page=1&pageSize=1", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sub_regions: null, regions: null, searchQuery: [locality.name] }) }), staleTime: 600000 });
  const landmarks = useQuery({ queryKey: ["listing-locality-landmarks", locality.projectId, category], enabled: near && !!locality.projectId, queryFn: () => read<LocalityLandmark[]>(`/api/localities/landmarks?projectId=${encodeURIComponent(locality.projectId!)}&category=${category}`), staleTime: 600000 });
  const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  const directions = selected && apiKey && locality.coords ? localityDirectionsUrl(apiKey, locality.coords, [selected.latitude, selected.longitude]) : null;
  const select = (item: LocalityLandmark) => {
    if (!locality.coords) return;
    clearTimeout(scrollTimer.current);
    setSelected(selected?._id === item._id ? null : item);
    if (selected?._id !== item._id && window.matchMedia("(max-width: 430px)").matches) scrollTimer.current = setTimeout(() => map.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 200);
  };
  return <div ref={section} className="rounded-md border border-rez-smoke bg-white p-4 sm:p-6 lg:p-8">
    <div className="grid gap-6 md:grid-cols-2">
      <div className="relative h-[300px] overflow-hidden rounded-xl bg-gray-100 max-[430px]:h-[130px]">
        <Image key={preview.data?.image} src={preview.data?.image || "/images/empty.gif"} alt={locality.name} fill unoptimized className="object-cover" onError={event => { event.currentTarget.src = "/images/empty.gif"; }} />
        <div className="absolute inset-0 bg-black/40" aria-hidden />
        <div className="absolute inset-x-0 bottom-4 px-3 text-center text-base font-semibold text-white sm:text-lg">
          {preview.isPending ? "Loading locality…" : <>Explore <span className="text-[#3b82f6]">{locality.name}</span></>}
        </div>
        {preview.data?.id && <a href={`/locality/${encodeURIComponent(preview.data.id)}`} target="_blank" rel="noopener noreferrer" aria-label={`Explore ${locality.name}`} className="absolute inset-0 cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-black" />}
      </div>
      <div ref={map} className="scroll-mt-32">
        {!locality.coords ? <div className="grid h-[300px] place-items-center rounded-lg bg-gray-100 p-5 text-center text-sm">Map unavailable for this listing.</div> : !apiKey ? <div className="grid h-[300px] place-items-center rounded-lg bg-gray-100 p-5 text-center text-sm">Map unavailable. Google Maps configuration is required.</div> : directions ? <iframe title={`Driving directions to ${selected?.placeName}`} src={directions} width="100%" height="300" className="rounded-lg border-0" loading="lazy" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /> : near ? <LocalityMap apiKey={apiKey} coords={locality.coords} landmarks={landmarks.data ?? emptyLandmarks} loading={landmarks.isLoading} /> : mapPlaceholder}
      </div>
    </div>
    {locality.projectId && <>
    <div className="mt-8 flex gap-2 overflow-x-auto pb-2" aria-label="Landmark categories">{localityCategories.map(([label, key]) => <button key={key} type="button" aria-pressed={category === key} className={`min-w-[130px] flex-1 whitespace-nowrap rounded-lg border px-3 py-2 text-xs ${category === key ? "border-black bg-black font-semibold text-white" : "border-gray-400 bg-white"}`} onClick={() => { clearTimeout(scrollTimer.current); setSelected(null); setCategory(key); }}>{label}</button>)}</div>
    <p className="my-3 text-center text-xs text-rez-graphite">{locality.coords ? "Tap a landmark to see live directions" : "Nearby directions are unavailable for this listing."}</p>
    {landmarks.isPending ? <p role="status" className="py-5 text-center text-sm">Loading landmarks…</p> : landmarks.isError ? <p role="alert" className="py-5 text-center text-sm">Unable to load landmarks. <button onClick={() => landmarks.refetch()} className="underline">Retry</button></p> : !landmarks.data?.length ? <p className="py-5 text-center text-sm">No landmarks found.</p> : landmarks.data.map(item => <button type="button" key={item._id} aria-pressed={selected?._id === item._id} onClick={() => select(item)} disabled={!locality.coords} className={`flex w-full items-center justify-between gap-3 border-b border-gray-200 px-3 py-3 text-left text-sm disabled:cursor-not-allowed disabled:opacity-60 ${selected?._id === item._id ? "bg-blue-50" : "hover:bg-gray-50"}`}><span className="flex min-w-0 items-center gap-3"><Image src={item.icon || "/images/amenity-fallback.svg"} alt="" width={24} height={24} unoptimized className="size-6 shrink-0" onError={event => { event.currentTarget.src = "/images/amenity-fallback.svg"; }} /><span>{item.placeName}</span></span><span className="shrink-0 text-xs">{item.distance.toFixed(2)} kms</span></button>)}
    </>}
  </div>;
}
