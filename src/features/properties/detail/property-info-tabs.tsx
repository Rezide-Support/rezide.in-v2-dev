"use client";

import { formatAreaNumber } from "@/lib/format";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronDown } from "lucide-react";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { formatNumber } from "@/lib/format";
import { projectPath } from "@/lib/project-url";
import type { Project, Property, RoomDimension } from "@/types/models";
import { BackendAmenityTile as AmenityTile } from "./amenity-list";
import { DashList, TAB_FOCUS, UnderlinedField } from "./detail-ui";
import { roomArea } from "./format";
import { propertyFields } from "./property-fields";
import { ScrollIndicator } from "@/components/common/scroll-indicator";


import { ListingLocality, hasListingLocality } from "./listing-locality";
import type { PropertyConfigurationOption } from "@/services/catalog";

const subscribeMobile = (callback: () => void) => {
  const media = window.matchMedia("(max-width: 1023px)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
};
const mobileSnapshot = () => window.matchMedia("(max-width: 1023px)").matches;
const serverSnapshot = () => false;

function InfoPanel({ stacked, value, title, className, headerContent, children }: { stacked: boolean; value: string; title: string; className?: string; headerContent?: ReactNode; children: ReactNode }) {
  if (!stacked) return <TabsContent value={value} className={`${className ?? ""} lg:flex-1 data-[state=inactive]:hidden`}>{children}</TabsContent>;
  return <section id={value === "locality" ? "neighborhood" : value} className="scroll-mt-32"><h2 className={`${headerContent ? "mb-1" : "mb-4"} px-2 text-sm font-semibold uppercase`}>{title}</h2>{headerContent}<div className={className}>{children}</div></section>;
}

const panel = "rounded-md border border-[#c4c4c4] bg-[#fafafa] p-5 sm:p-8 lg:min-h-[400px] lg:px-12 lg:py-10";

function Empty({ children }: { children: string }) {
  return <p className="py-10 text-center text-[max(12px,calc(15px*var(--property-type-scale,1)))] text-rez-graphite">{children}</p>;
}

/** "18.58" (feet, two decimals, as rezide.in prints them). */
const feet = (n: number) => n.toFixed(2);

/** rezide.in's room boxes: name, length × breadth, and floor area, two to four to a row. */
export function RoomDimensions({ rooms }: { rooms: RoomDimension[] }) {
  return (
    <ul className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-4" aria-label="Room dimensions">
      {rooms.map((r, i) => (
        <li key={`${r.name}-${i}`} className="rounded-[12px] border border-gray-300 bg-white px-4 py-2">
          <p className="text-xs font-semibold text-black md:text-sm">{r.name}</p>
          <p className="text-xs text-gray-400">
            {feet(r.length)}&quot; x {feet(r.width)}&quot;
          </p>
          <p className="text-xs text-gray-400">{Number((r.area ?? roomArea(r)).toFixed(2))} sq.ft. Area</p>
        </li>
      ))}
    </ul>
  );
}

/** v1 info tabs under the gallery. Pass `value` + `onValueChange` to drive the tab from outside (the phone section menu does). */
export function PropertyInfoTabs({ property: p, project, configurations = [], value, onValueChange }: { property: Property; project?: Project | null; configurations?: PropertyConfigurationOption[]; value?: string; onValueChange?: (value: string) => void }) {
  const [selectedId, setSelectedId] = useState("");
  const [internalTab, setInternalTab] = useState("property");
  const selectTab = (tab: string) => {
    setInternalTab(tab);
    onValueChange?.(tab);
  };
  const [openConfigurationTab, setOpenConfigurationTab] = useState<string | null>(null);
  const [openMobileConfigurationSection, setOpenMobileConfigurationSection] = useState<string | null>(null);
  const selected = configurations.find(option => option.id === selectedId);
  const displayProperty = selected?.property ?? p;
  const rooms = displayProperty.rooms ?? [];
  const hasAmenities = displayProperty.amenities.length > 0 || (displayProperty.furnishingItems?.length ?? 0) > 0;
  const stacked = useSyncExternalStore(subscribeMobile, mobileSnapshot, serverSnapshot);
  const mobileSelector = (section: string) => stacked && configurations.length > 0 ? (
    <DropdownMenu
      open={openMobileConfigurationSection === section}
      onOpenChange={(open) => setOpenMobileConfigurationSection(open ? section : null)}
    >
      <DropdownMenuTrigger asChild>
        <button className="mx-auto mb-2 flex w-full max-w-[230px] justify-center border-b border-[#777] px-2 py-2 text-center text-sm font-semibold text-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-rez-mocaccino">
          {selected?.name ?? configurations[0]?.name}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="center"
        sideOffset={4}
        className="w-max min-w-[180px] rounded-md border-0 bg-black p-1 text-white shadow-md"
      >
        {configurations.map(option => (
          <DropdownMenuItem
            key={option.id}
            onSelect={() => setSelectedId(option.id)}
            className={`rounded-[5px] px-3 py-2 text-sm font-semibold text-white focus:bg-[#292929] focus:text-white${(selectedId || configurations[0]?.id) === option.id ? " bg-[#111111]" : ""}`}
          >
            {option.name}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  ) : null;
  return (
    <Tabs value={value ?? internalTab} onValueChange={selectTab} className="min-w-0 gap-7 lg:flex-1 lg:flex-col lg:gap-3">
      <div className={stacked ? "hidden" : "shrink-0"}><ScrollIndicator>
      <TabsList
        aria-label="Property information"
        className="flex h-auto w-full justify-start gap-0 overflow-x-auto rounded-[6px] border border-rez-smoke bg-white p-0 scrollbar-none group-data-horizontal/tabs:h-auto"
      >
        {[
          ["property", "Property"],
          // rezide.in's "Dimensions" tab, when the unit's configuration lists its rooms.
          ...(rooms.length ? [["dimensions", "Dimensions"]] : []),
          ...(hasAmenities ? [["amenities", "Amenities"]] : []),
          ...(!p.projectHidden && project ? [["project", "Project"]] : []),
          ...(hasListingLocality(p) ? [["locality", "Locality"]] : []),
        ].map(([value, label]) => {
          const hasConfigurationMenu = configurations.length > 0 && (value === "property" || value === "dimensions");
          const trigger = (
            <TabsTrigger
              key={value}
              value={value}
              className={`h-9 min-w-[88px] flex-1 rounded-[6px] border-0 px-3 text-sm font-medium text-rez-graphite after:hidden data-[state=inactive]:hover:text-black data-active:bg-black data-active:font-semibold data-active:text-rez-full-white data-active:shadow-none data-active:hover:text-rez-full-white ${TAB_FOCUS}${hasConfigurationMenu ? " w-full gap-1" : ""}`}
            >
              {label}
              {hasConfigurationMenu && <ChevronDown aria-hidden="true" className="size-3.5" />}
            </TabsTrigger>
          );
          if (!hasConfigurationMenu) return trigger;

          return (
            <div key={value} role="presentation" className="relative flex min-w-[88px] flex-1">
              {trigger}
              <DropdownMenu
                open={openConfigurationTab === value}
                onOpenChange={(open) => {
                  setOpenConfigurationTab(open ? value : null);
                  if (open) selectTab(value);
                }}
              >
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={`${label} unit configuration`}
                    className="absolute inset-0 z-10 w-full rounded-[6px] bg-transparent focus-visible:outline-none"
                  />
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="center"
                  sideOffset={4}
                  className="w-max min-w-[150px] rounded-md border-4 border-white bg-black p-1 text-white shadow-md"
                >
                  {configurations.map(option => (
                    <DropdownMenuItem
                      key={option.id}
                      onSelect={() => setSelectedId(option.id)}
                      className={`rounded-[5px] px-3 py-2 text-sm font-semibold text-white focus:bg-[#292929] focus:text-white${(selectedId || configurations[0]?.id) === option.id ? " bg-[#111111]" : ""}`}
                    >
                      {option.name}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        })}
      </TabsList>
      </ScrollIndicator></div>

      <InfoPanel stacked={stacked} value="property" title="Property detail" className={panel} headerContent={mobileSelector("property")}>
        <dl className="grid grid-cols-2 gap-x-5 gap-y-6 sm:gap-x-11 sm:gap-y-9 md:grid-cols-3 lg:gap-y-11 [&_dt]:font-medium [&_dt]:tracking-normal [&_dt]:text-[#727272] [&_dd]:border-[#bdbdbd] [&_dd]:font-semibold">
          {propertyFields(displayProperty).map((f) => (
            <UnderlinedField key={f.label} label={f.label} value={f.value} upper />
          ))}
        </dl>
      </InfoPanel>

      {rooms.length > 0 && <InfoPanel stacked={stacked} value="dimensions" title="Room dimensions" className={panel} headerContent={mobileSelector("dimensions")}>
        <RoomDimensions rooms={rooms} />
      </InfoPanel>}

      {hasAmenities && <InfoPanel stacked={stacked} value="amenities" title="Amenities" className={`${panel} flex flex-col gap-6`}>
        <section aria-labelledby="amen-prop" className="flex flex-col gap-4">
          <h3 id="amen-prop" className="text-lg font-semibold">
            Property amenities
          </h3>
          <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {p.amenities.map((a) => (
              <li key={a}>
                <AmenityTile name={a} />
              </li>
            ))}
          </ul>
        </section>
          <section aria-labelledby="amen-furn" className="flex flex-col gap-4">
            <h3 id="amen-furn" className="text-lg font-semibold">
              Furnishing amenities
            </h3>
            {p.furnishingItems?.length ? (
              <ul className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {p.furnishingItems.map((a) => (
                  <li key={a}>
                    <AmenityTile name={a} />
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
      </InfoPanel>}

      {(!p.projectHidden && !!project) && <InfoPanel stacked={stacked} value="project" title="Project information" className={panel}>
        {project ? (
          <div className="flex flex-col gap-8 md:gap-6">
            <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-4">
              <Link href={projectPath(project)} aria-label={`View ${project.name}`} className="relative block aspect-[16/10] overflow-hidden bg-rez-cloud focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black md:h-[350px] md:aspect-auto md:rounded-lg lg:h-[420px]">
                <Image src={project.images[0]} alt={project.name} fill sizes="(min-width: 768px) 30vw, 100vw" quality={70} className="object-cover" />
              </Link>
              <div className="flex min-w-0 flex-col gap-5 bg-white px-3 pt-6 pb-3 md:h-[350px] md:gap-4 md:p-4 lg:h-[420px]">
                <h3 className="text-sm font-semibold uppercase md:text-[max(12px,calc(15px*var(--property-type-scale,1)))] md:tracking-[0.02em]">{project.name} – key features</h3>
                <div role="region" aria-label={`${project.name} description`} tabIndex={0} className="min-h-0 outline-none focus-visible:ring-2 focus-visible:ring-rez-mocaccino md:flex-1 md:overflow-y-auto md:pr-3 md:[scrollbar-color:#e1e1e6_transparent] md:[scrollbar-width:thin]">
                  <DashList items={project.highlights?.length ? project.highlights : project.description?.trim() ? [project.description] : [project.configurations, project.possessionLabel]} />
                </div>
              </div>
            </div>
            <dl className="grid grid-cols-3 gap-3 max-md:items-end max-md:[&_dt]:text-[0.6875rem] max-md:[&_dt]:tracking-normal max-md:[&_dd]:font-normal sm:gap-11">
              <UnderlinedField label="No. of towers" value={project.listingStatistics ? project.listingStatistics.towers ?? "-" : project.towers} upper />
              <UnderlinedField label="Total units" value={project.listingStatistics ? project.listingStatistics.units == null ? "-" : formatNumber(project.listingStatistics.units) : formatNumber(project.units)} upper />
              <UnderlinedField label="Total area" value={project.listingStatistics ? project.listingStatistics.area == null ? "-" : `${formatAreaNumber(project.listingStatistics.area)} ${project.listingStatistics.areaUnit || ""}`.trim() : `${project.acres} acres`} upper />
            </dl>
          </div>
        ) : (
          <Empty>{`This ${p.unitType.toLowerCase()} isn't part of a project listed on Rezide (${(p.projectType ?? "standalone").toLowerCase()}).`}</Empty>
        )}
      </InfoPanel>}

      {hasListingLocality(p) && <InfoPanel stacked={stacked} value="locality" title="Locality" className="lg:flex lg:flex-col lg:[&>div]:flex-1">
        <ListingLocality property={p} />
      </InfoPanel>}
    </Tabs>
  );
}
