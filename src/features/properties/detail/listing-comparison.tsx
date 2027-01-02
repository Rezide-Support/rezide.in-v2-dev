"use client";

import Image from "next/image";
import Link from "next/link";
import { Fragment, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Box, ChevronDown, ChevronsUpDown, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { defaultProjectCriteria, defaultPropertyCriteria } from "@/features/search/criteria";
import { projectQueries, propertyQueries } from "@/lib/queries";
import { formatAreaNumber, formatDate } from "@/lib/format";
import { propertyHref } from "@/lib/property-url";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { useSession } from "@/stores/session";
import type { Property } from "@/types/models";
import { priceLabel } from "../price-label";
import { AmenityList, amenityNames, INITIAL_AMENITY_COUNT } from "./amenity-list";
import { SectionHeading } from "./detail-ui";
import { formatRupees } from "./format";
import { ListingComparisonPdfButton } from "./listing-file-viewer";
import { ComparisonPhoto, comparisonPhotoUrl } from "./comparison-photo";
import { SaveIconButton } from "./save-actions";
import { directionCode } from "./property-fields";

type ComparisonRow = {
  label: string;
  value: (property: Property) => ReactNode;
  display?: "area-type" | "area" | "room";
  roomName?: string;
};
type Group = { name: string; expandable?: boolean; rows: ComparisonRow[] };
const dash = (value: ReactNode) => value === undefined || value === "" ? "-" : value;
const dimensionLabel = (value: number | undefined) =>
  value === undefined ? "-" : value.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const propertyAge = (age: number | undefined) => {
  if (age === undefined) return undefined;
  let years = Math.floor(age);
  let months = Math.round((age - years) * 12);
  if (months === 12) {
    years += 1;
    months = 0;
  }
  const yearLabel = `${years} ${years === 1 ? "year" : "years"}`;
  return months ? `${yearLabel} ${months} ${months === 1 ? "month" : "months"}` : yearLabel;
};
const groups: Group[] = [
  { name: "Commercial", rows: [
    { label: "Availability Date", value: p => p.availableFrom ? formatDate(p.availableFrom) : p.availability },
    { label: "Price", value: p => p.priceHidden ? priceLabel(p) : `${formatRupees(p.price)}/-` },
    { label: "Security deposit", value: p => p.priceHidden || p.securityDeposit === undefined ? undefined : `${formatRupees(p.securityDeposit)}/-` },
    { label: "Rate Psf.", value: p => {
      if (p.priceHidden) return undefined;
      const rate = p.ratePerSqft ?? (p.areaSqft ? p.price / p.areaSqft : undefined);
      return rate === undefined ? undefined : `${formatRupees(rate)}/-`;
    } },
  ] },
  { name: "Location", rows: [
    { label: "City", value: p => p.city }, { label: "Locality", value: p => p.localityName ?? p.locality },
    { label: "Complex name", value: p => p.projectHidden ? undefined : p.projectName },
  ] },
  { name: "Property summary", expandable: true, rows: [
    { label: "Property type", value: p => p.unitType },
    { label: "Tower", value: p => p.tower },
    { label: "Age of property", value: p => propertyAge(p.ageYears) },
    { label: "Total floors", value: p => p.totalFloors },
    { label: "Apartment on floor", value: p => p.floorLabel ?? p.floor },
    { label: "Unit no", value: p => p.unitNo },
    { label: "Bedrooms", value: p => p.unitType === "Studio" ? "Studio" : p.bhk === undefined ? undefined : `${p.bhk} BHK` },
    { label: "Bathrooms", value: p => p.bathrooms },
    { label: "Balconies", value: p => p.balconies },
    { label: "Car parks", value: p => p.parking },
    { label: "View / Overlooking", value: p => p.view },
    {
      label: "Vastu (Main Door)",
      value: p => (
        <div className="flex flex-wrap gap-2">
          {([["Entry", p.vastuEntry], ["Exit", p.vastuExit]] as const).map(([label, direction]) => (
            <span key={label} className="inline-flex items-center gap-2">
              {label}
              <span className="inline-flex h-8 w-16 shrink-0 items-center justify-center bg-[#f4f4f5] text-[13px] font-semibold text-[#171717]">
                {directionCode(direction)}
              </span>
            </span>
          ))}
        </div>
      ),
    },
  ] },
  { name: "Property configuration", expandable: true, rows: [] },
  { name: "Furnishing", rows: [] },
  { name: "Apartment amenities", rows: [] },
  { name: "Project amenities", rows: [] },
];

function ConfigurationCell({ property, row }: { property?: Property; row: ComparisonRow }) {
  const value = property ? row.value(property) : row.display === "area-type" ? "Rera" : row.display === "area" ? 0 : undefined;
  const badge = "inline-flex h-9 min-w-16 shrink-0 items-center justify-center bg-[#f4f4f5] px-3 text-[13px] font-semibold text-[#171717]";

  if (row.display === "area-type" || row.display === "area") {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span>Area</span>
        <span className={badge}>{dash(value)}</span>
      </div>
    );
  }

  if (row.display === "room") {
    const room = property?.rooms?.find((item) => item.name === row.roomName);
    return (
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <span>L</span>
        <span className={badge}>{dimensionLabel(room?.length)}</span>
        <span>B</span>
        <span className={badge}>{dimensionLabel(room?.width)}</span>
        <span>Area</span>
        <span className={badge}>-</span>
      </div>
    );
  }

  return dash(value);
}

function FurnishingComparisonRows({
  columns,
  cell,
  sectionCell,
  expanded,
  onToggle,
}: {
  columns: (Property | undefined)[];
  cell: string;
  sectionCell: string;
  expanded: boolean;
  onToggle: () => void;
}) {
  const hasMore = columns.some(property => amenityNames(property?.furnishingItems).length > INITIAL_AMENITY_COUNT);

  return (
    <Fragment>
      <tr>
        <th colSpan={columns.length + 1} className={sectionCell}>Furnishing</th>
      </tr>
      <tr>
        <th scope="row" className={`${cell} font-medium text-[#4a4a4a]`}>Status</th>
        {columns.map((property, index) => (
          <td key={property?.id ?? index} className={`${cell} text-center text-[12px] font-semibold`}>
            {property?.furnishingLabel || property?.furnishing || "-"}
          </td>
        ))}
      </tr>
      <tr>
        <th scope="row" className={cell}>
          <span className="sr-only">Furnishing items</span>
        </th>
        {columns.map((property, index) => {
          return (
            <td key={property?.id ?? index} className={`${cell} align-top`}>
              <AmenityList items={property?.furnishingItems} expanded={expanded} />
            </td>
          );
        })}
      </tr>
      {hasMore && (
        <tr className="print:hidden">
          <td colSpan={columns.length + 1} className={`${cell} text-center`}>
            <button
              type="button"
              aria-expanded={expanded}
              className="rounded-full border border-[#d0d0d0] bg-white px-4 py-1 text-[11px] font-medium text-[#2f2f2f]"
              onClick={onToggle}
            >
              {expanded ? "View Less" : "View More"}
            </button>
          </td>
        </tr>
      )}
    </Fragment>
  );
}

function ApartmentAmenityComparisonRows({
  columns,
  cell,
  sectionCell,
  expanded,
  onToggle,
}: {
  columns: (Property | undefined)[];
  cell: string;
  sectionCell: string;
  expanded: boolean;
  onToggle: () => void;
}) {
  const hasMore = columns.some(property => amenityNames(property?.amenities).length > INITIAL_AMENITY_COUNT);

  return (
    <Fragment>
      <tr>
        <th colSpan={columns.length + 1} className={sectionCell}>Apartment amenities</th>
      </tr>
      <tr>
        <th scope="row" className={cell}>
          <span className="sr-only">Apartment amenities</span>
        </th>
        {columns.map((property, index) => {
          return (
            <td key={property?.id ?? index} className={`${cell} align-top`}>
              <AmenityList items={property?.amenities} expanded={expanded} />
            </td>
          );
        })}
      </tr>
      {hasMore && (
        <tr className="print:hidden">
          <td colSpan={columns.length + 1} className={`${cell} text-center`}>
            <button
              type="button"
              aria-expanded={expanded}
              className="rounded-full border border-[#d0d0d0] bg-white px-4 py-1 text-[11px] font-medium text-[#2f2f2f]"
              onClick={onToggle}
            >
              {expanded ? "View Less" : "View More"}
            </button>
          </td>
        </tr>
      )}
    </Fragment>
  );
}

function ProjectAmenityComparisonRows({
  columns,
  cell,
  sectionCell,
  expanded,
  onToggle,
}: {
  columns: (Property | undefined)[];
  cell: string;
  sectionCell: string;
  expanded: boolean;
  onToggle: () => void;
}) {
  const hasMore = columns.some(property => amenityNames(property?.projectAmenities).length > INITIAL_AMENITY_COUNT);

  return (
    <Fragment>
      <tr>
        <th colSpan={columns.length + 1} className={sectionCell}>Project amenities</th>
      </tr>
      <tr>
        <th scope="row" className={cell}>
          <span className="sr-only">Project amenities</span>
        </th>
        {columns.map((property, index) => {
          return (
            <td key={property?.id ?? index} className={`${cell} align-top`}>
              <AmenityList items={property?.projectAmenities} expanded={expanded} />
            </td>
          );
        })}
      </tr>
      {hasMore && (
        <tr className="print:hidden">
          <td colSpan={columns.length + 1} className={`${cell} text-center`}>
            <button
              type="button"
              aria-expanded={expanded}
              className="rounded-full border border-[#d0d0d0] bg-white px-4 py-1 text-[11px] font-medium text-[#2f2f2f]"
              onClick={onToggle}
            >
              {expanded ? "View Less" : "View More"}
            </button>
          </td>
        </tr>
      )}
      <tr>
        <td className={cell} />
        {columns.map((property, index) => (
          <td key={property?.id ?? index} className={`${cell} text-center`}>
            {property?.id ? (
              <Link
                prefetch={false}
                href={propertyHref(property)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-2 rounded-full border border-[#d9d9d9] bg-white px-4 text-[11px] font-medium text-[#242424] shadow-sm hover:bg-[#f7f7f7]"
              >
                View Details
                <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            ) : (
              "-"
            )}
          </td>
        ))}
      </tr>
    </Fragment>
  );
}

function ComparisonSelect({ label, value, options, empty, loading, onChange, onSearch }: {
  label: string; value: string; options: { id: string; name: string }[]; empty: string;
  loading?: boolean; onChange: (id: string) => void; onSearch?: (query: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const selected = options.find(item => item.id === value);
  const filtered = onSearch ? options : options.filter(item => item.name.toLowerCase().includes(search.toLowerCase()));
  return <Popover open={open} onOpenChange={setOpen}>
    <div className="relative">
      <PopoverTrigger asChild>
        <button type="button" aria-label={`Select comparison ${label}`} className="flex h-11 w-full items-center justify-between gap-2 rounded-md border border-[#dfe1e3] bg-white px-4 text-left text-[13px] font-normal text-rez-graphite shadow-sm hover:bg-[#f5f5f5] max-md:h-9">
          <span className="truncate">{selected?.name ?? `Select ${label}...`}</span><ChevronsUpDown className="size-4 shrink-0 text-[#aeb0b8]" />
        </button>
      </PopoverTrigger>
      {value && <button type="button" aria-label={`Clear ${label}`} onClick={() => onChange("")} className="absolute top-0 right-10 flex h-11 items-center text-[#aeb0b8] max-md:h-9"><X className="size-4" /></button>}
    </div>
    <PopoverContent align="start" side="bottom" className="w-[var(--radix-popover-trigger-width)] gap-0 rounded-md border border-[#dfe1e3] bg-white p-0 font-sans text-[13px] font-normal shadow-lg">
      <div className="flex items-center gap-2 border-b border-[#dfe1e3] px-4 py-3"><Search className="size-4 shrink-0 text-[#888]" /><input aria-label={`Search ${label}`} placeholder={`Search ${label}...`} value={search} onChange={event => { setSearch(event.target.value); onSearch?.(event.target.value); }} className="w-full bg-transparent text-[13px] outline-none" /></div>
      <div className="max-h-48 overflow-y-auto p-1" role="listbox" aria-label={`${label} options`}>
        {loading ? <p className="px-3 py-6 text-center">Loading...</p> : filtered.length ? filtered.map(item => <button type="button" role="option" aria-selected={item.id === value} key={item.id} className="w-full rounded px-4 py-2 text-left text-[13px] hover:bg-[#f4f4f5] focus-visible:bg-[#f4f4f5]" onClick={() => { onChange(item.id); setOpen(false); }}>{item.name}</button>) : <p className="px-3 py-7 text-center">{empty}</p>}
      </div>
    </PopoverContent>
  </Popover>;
}

function ComparisonPicker({ property, excluded, onAdd }: { property: Property; excluded: string[]; onAdd: (property: Property) => void }) {
  const [search, setSearch] = useState("");
  const [projectId, setProjectId] = useState("");
  const [projectName, setProjectName] = useState("");
  const [listingId, setListingId] = useState("");
  // Searched once typing pauses, not on every letter (performance audit PERF-59).
  const typed = search.trim();
  const query = useDebouncedValue(typed, 300);
  const settling = typed !== query;
  const projects = useQuery({ ...projectQueries.search(defaultProjectCriteria({ city: property.city, q: query, perPage: 50 })), enabled: !!query });
  const projectOptions = projects.data?.items.map(item => ({ id: item.id, name: item.name })) ?? [];
  if (projectId && !projectOptions.some(item => item.id === projectId)) projectOptions.unshift({ id: projectId, name: projectName });
  const listings = useQuery({ ...propertyQueries.search(defaultPropertyCriteria({ city: property.city, intent: property.intent, category: property.category, q: projectName, perPage: 50 })), enabled: !!projectId });
  const candidates = listings.data?.items.filter(item => item.intent === property.intent && item.projectId === projectId && !excluded.includes(item.id)) ?? [];
  return <div className="flex flex-col gap-2 print:hidden">
    <span className="mb-1 text-base font-semibold text-[#1f1f1f]">Add Property</span>
    <ComparisonSelect label="project" value={projectId} options={projectOptions} onSearch={setSearch} loading={!!typed && (settling || projects.isFetching)} empty={typed ? "No project found." : "Please search project."} onChange={id => { setProjectId(id); setProjectName(projectOptions.find(item => item.id === id)?.name ?? ""); setListingId(""); }} />
    <ComparisonSelect label="unit" value={listingId} options={candidates.map(item => ({ id: item.id, name: item.title }))} loading={!!projectId && listings.isFetching} empty="No unit found." onChange={setListingId} />
    {projects.isError && !!typed && !settling && <button type="button" className="text-xs underline" onClick={() => projects.refetch()}>Retry projects</button>}
    {listings.isError && <button type="button" className="text-xs underline" onClick={() => listings.refetch()}>Retry units</button>}
    <Button className="mt-3 h-11 w-full rounded-md bg-[#18181b] text-base font-semibold text-white shadow-sm hover:bg-[#303033] max-md:mt-2 max-md:h-9 max-md:text-sm" onClick={() => {
      if (!projectId) { toast.error("Please select a project.", { position: "bottom-right" }); return; }
      const item = candidates.find(p => p.id === listingId);
      if (!item) { toast.error("Please select a unit.", { position: "bottom-right" }); return; }
      onAdd(item);
    }}>Add to Compare</Button>
  </div>;
}

/** Keeps detail-page selections independent of the saved directory comparison. */
export function ListingComparison({ property }: { property: Property }) {
  const { status } = useSession();
  const [selected, setSelected] = useState<Property[]>([]);
  const [expanded, setExpanded] = useState<string[]>([]);
  const ids = selected.map(item => item.id);
  const records = useQuery({
    queryKey: ["listing-comparison", ...ids],
    enabled: status === "authenticated" && ids.length > 0,
    staleTime: 60_000,
    queryFn: async ({ signal }): Promise<Property[]> => {
      const response = await fetch("/api/properties/by-ids", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ listingIds: ids }), signal });
      if (!response.ok) throw new Error("Couldn't load comparison properties.");
      const data = await response.json();
      return Array.isArray(data.items) ? data.items : [];
    },
  });
  if (status !== "authenticated") return null;
  const columns = ids.map(id => id === property.id ? property : records.data?.find(p => p.id === id && p.intent === property.intent) ?? selected.find(p => p.id === id));
  while (columns.length < 3) columns.push(undefined);
  const remove = (id: string) => setSelected(current => current.filter(item => item.id !== id));
  const add = (candidate: Property) => {
    if (candidate.intent !== property.intent || selected.some(item => item.id === candidate.id)) return;
    if (selected.length >= 3) {
      toast.error("You can compare up to three properties of the same purpose.");
      return;
    }
    setSelected(current => current.length >= 3 || current.some(item => item.id === candidate.id)
      ? current
      : [...current, candidate]);
  };
  const compareTitle = property.unitType ? `Compare this ${property.unitType.toLowerCase()}` : "Compare this apartment";
  const roomNames = [...new Set(columns.flatMap((item) => item?.rooms?.map((room) => room.name) ?? []))];
  const configurationRows: ComparisonRow[] = [
    { label: "Area Type", value: (p) => p.areaType ?? p.areaBasis, display: "area-type" },
    { label: "Area", value: (p) => p.areaKnown === false ? undefined : formatAreaNumber(p.areaSqft), display: "area" },
    ...roomNames.map((name): ComparisonRow => ({
      label: name,
      value: () => undefined,
      display: "room",
      roomName: name,
    })),
  ];
  const visibleGroups = groups.map(group => group.name === "Commercial"
    ? {
        ...group,
        rows: group.rows
          .filter(row => property.intent === "rent" || row.label !== "Security deposit")
          .map(row => row.label === "Price"
            ? { ...row, label: property.intent === "rent" ? "Monthly Rent" : "Sale Price" }
            : row),
      }
    : group.name === "Property configuration"
      ? { ...group, expandable: configurationRows.length > 15, rows: configurationRows }
      : group.name === "Location" && property.projectHidden
        ? { ...group, rows: group.rows.filter(row => row.label !== "Complex name") }
        : group);
  const cell = "border border-[#dfe1e3] bg-white px-2 py-2.5 align-top text-base text-[#1f1f1f] [overflow-wrap:anywhere] max-md:py-2 max-md:text-sm";
  const headerCell = "border border-[#dfe1e3] bg-[#f8f8fa] px-2 py-5 align-top text-left [overflow-wrap:anywhere] max-md:bg-white max-md:px-4 max-md:py-3 xl:px-5";
  const sectionCell = "border border-[#dfe1e3] bg-[#ebebeb] px-2 py-2.5 text-base font-semibold uppercase text-[#2f2f2f] max-md:py-2 max-md:text-sm";
  const photoLabels = [...new Set(columns.flatMap((item) => item?.propertyPhotos?.map((photo) => photo.label) ?? []))];
  const visiblePhotoLabels = photoLabels.filter(label => columns.some(item =>
    comparisonPhotoUrl(item?.propertyPhotos?.find(photo => photo.label === label)?.url)
  ));

  return (
    <section id="compare" className="listing-comparison mt-8 flex min-w-0 scroll-mt-32 flex-col gap-4" aria-label="Property comparison table">
      <SectionHeading className="text-center max-md:px-2 max-md:text-left max-md:text-sm lg:text-[max(12px,calc(26px*var(--property-type-scale,1)))]">{compareTitle}</SectionHeading>

      {records.isError && (
        <p role="alert" className="text-sm">
          Comparison details couldn&apos;t be loaded. <button className="underline" onClick={() => records.refetch()}>Try again</button>
        </p>
      )}

      <div className="min-w-0 overflow-x-auto border border-[#dfe1e3] bg-[#f5f5f5]" tabIndex={0} role="region" aria-label="Property comparison table">
        <table className="w-full min-w-[800px] table-fixed border-collapse text-left text-xs md:min-w-[1120px] lg:min-w-0 [&_button]:max-w-full lg:[&_button]:whitespace-normal">
          <caption className="sr-only">Compare up to three {property.intent === "rent" ? "rental" : "sale"} properties.</caption>
          <thead>
            <tr>
              <th className={`${headerCell.replace("align-top", "align-middle")} w-[25%] text-center`}>
                <div className="flex w-full items-center justify-center">
                <ListingComparisonPdfButton
                  ids={columns.flatMap(listing => listing ? [listing.id] : [])}
                  className="mx-auto h-11 rounded-md bg-[#1a1a1a] px-5 text-base font-semibold text-white max-md:h-9 max-md:px-3 max-md:text-sm"
                />
                </div>
              </th>

              {columns.map((p, index) => (
                <th key={p?.id ?? index} className={`${headerCell} w-[25%] align-top`}>
                  {p ? (
                    <div className="relative rounded-lg bg-[#ededed] p-2 pb-4">
                      <div className="relative aspect-[4/3] border border-[#bdbdbd]">
                        <Image
                          src={p.images[0] ?? "/images/placeholder-property.jpg"}
                          alt={p.title}
                          width={320}
                          height={240}
                          className="h-full w-full object-contain"
                        />
                        <SaveIconButton
                          list="shortlist"
                          kind="property"
                          id={p.id}
                          title={p.title}
                          intent={p.intent}
                          className="absolute top-2.5 right-4 size-7 rounded-full bg-transparent! hover:bg-white/80! print:hidden"
                        />
                      </div>
                      <button
                        type="button"
                        aria-label={`Remove ${p.title} from comparison`}
                        className="absolute -top-2 -right-1 z-10 flex size-6 items-center justify-center rounded-full border border-[#dedede] bg-[#fafafa] text-[#ff5656] hover:bg-white print:hidden"
                        onClick={() => remove(p.id)}
                      >
                        <X className="size-4" aria-hidden />
                      </button>
                      <p className="mt-2 text-center text-sm font-semibold text-[#262626]">{p.title}</p>
                    </div>
                  ) : ids[index] ? (
                    <div className="py-2 text-[12px] text-[#4a4a4a]">
                      {records.isFetching ? "Loading…" : "Property unavailable"}
                      <button className="ml-1 underline" onClick={() => remove(ids[index])}>Remove</button>
                    </div>
                  ) : (
                    <div className="py-1"><ComparisonPicker property={property} excluded={columns.flatMap(item => item ? [item.id] : [])} onAdd={add} /></div>
                  )}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {visibleGroups.filter(group => !["Furnishing", "Apartment amenities", "Project amenities"].includes(group.name)).map(group => (
              <Fragment key={group.name}>
                <tr>
                  <th colSpan={columns.length + 1} className={`${sectionCell} ${group.name === "Commercial" ? "max-md:bg-[#f6f6f7]" : ""}`}>{group.name === "Commercial" ? "Commercials" : group.name}</th>
                </tr>

                {(group.expandable && !expanded.includes(group.name) ? group.rows.slice(0, group.name === "Property summary" ? 4 : 15) : group.rows).map((row) => (
                  <tr key={row.label}>
                    <th scope="row" className={`${cell} font-medium text-[#4a4a4a]`}>{row.label}</th>
                    {columns.map((p, index) => (
                      <td key={p?.id ?? index} className={cell}>
                        {group.name === "Property configuration"
                          ? <ConfigurationCell property={p} row={row} />
                          : p ? dash(row.value(p)) : "-"}
                      </td>
                    ))}
                  </tr>
                ))}

                {group.expandable && (
                  <tr className="print:hidden">
                    <td colSpan={columns.length + 1} className={`${cell} text-center`}>
                      <button
                        type="button"
                        aria-expanded={expanded.includes(group.name)}
                        className="inline-flex items-center gap-3 rounded-full border border-[#dfe1e3] bg-white px-4 py-1.5 text-[13px] font-medium text-[#2f2f2f]"
                        onClick={() => setExpanded((value) => value.includes(group.name) ? value.filter((name) => name !== group.name) : [...value, group.name])}
                      >
                        {expanded.includes(group.name) ? "View Less" : "View More"}
                        <ChevronDown aria-hidden className={`size-4 text-rez-graphite ${expanded.includes(group.name) ? "rotate-180" : ""}`} />
                      </button>
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}

            {(visiblePhotoLabels.length > 0 || ids.length === 0) && <tr>
              <th colSpan={columns.length + 1} className={sectionCell}>Property photos</th>
            </tr>}

            {ids.length === 0 && <>
              <tr className="print:hidden">
                <td colSpan={columns.length + 1} className={`${cell} text-center`}>
                  <button
                    type="button"
                    aria-expanded={expanded.includes("Property photos")}
                    className="inline-flex items-center gap-3 rounded-full border border-[#dfe1e3] bg-white px-4 py-1.5 text-[13px] font-medium text-[#2f2f2f] shadow-sm"
                    onClick={() => setExpanded(value => value.includes("Property photos") ? value.filter(name => name !== "Property photos") : [...value, "Property photos"])}
                  >
                    {expanded.includes("Property photos") ? "View Less" : "View More"}
                    <ChevronDown aria-hidden className={`size-4 text-rez-graphite ${expanded.includes("Property photos") ? "rotate-180" : ""}`} />
                  </button>
                </td>
              </tr>
            </>}

            {visiblePhotoLabels.map((label) => (
              <tr key={label}>
                <th scope="row" className="border border-[#dfe1e3] bg-[#f8f8fa] px-4 py-2 align-middle text-center text-[13px] font-medium text-black">
                  <span className="inline-flex items-center justify-center gap-3">
                    {label}
                    <Box className="size-4 shrink-0 text-rez-graphite" strokeWidth={1.6} aria-hidden />
                  </span>
                </th>
                {columns.map((p, index) => {
                  const photo = p?.propertyPhotos?.find((item) => item.label === label);
                  return (
                    <td key={p?.id ?? index} className="border border-[#dfe1e3] bg-[#f8f8fa] p-2 align-middle">
                      <ComparisonPhoto key={`${p?.id ?? index}:${photo?.url ?? ""}`} url={photo?.url} label={label} title={p?.title} />
                    </td>
                  );
                })}
              </tr>
            ))}

            <FurnishingComparisonRows
              columns={columns}
              cell={cell}
              sectionCell={sectionCell}
              expanded={expanded.includes("Furnishing")}
              onToggle={() => setExpanded(value => value.includes("Furnishing")
                ? value.filter(name => name !== "Furnishing")
                : [...value, "Furnishing"])}
            />

            <ApartmentAmenityComparisonRows
              columns={columns}
              cell={cell}
              sectionCell={sectionCell}
              expanded={expanded.includes("Apartment amenities")}
              onToggle={() => setExpanded(value => value.includes("Apartment amenities")
                ? value.filter(name => name !== "Apartment amenities")
                : [...value, "Apartment amenities"])}
            />

            <ProjectAmenityComparisonRows
              columns={columns}
              cell={cell}
              sectionCell={sectionCell}
              expanded={expanded.includes("Project amenities")}
              onToggle={() => setExpanded((value) => value.includes("Project amenities")
                ? value.filter((name) => name !== "Project amenities")
                : [...value, "Project amenities"])}
            />
          </tbody>
        </table>
      </div>
    </section>
  );
}
