"use client";

import Image from "next/image";
import Link from "next/link";
import { Fragment, useId, useRef, useState, type CSSProperties } from "react";
import { Building, ChevronDown, ChevronUp, Download, House, Info, LayoutGrid, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ProjectBrochureButton } from "./project-file-buttons";
import { ConfigurationRangeSheet } from "./configuration-range-sheet";
import { projectPlace } from "./project-place";
import { ContactBuilderDialog } from "./detail/contact-builder";
import { Viewer } from "@/features/properties/detail/media-gallery";
import { PROJECT_STATUS_LABEL } from "@/lib/constants";
import { projectPath, type ProjectLinkable } from "@/lib/project-url";
import { formatAreaNumber, formatNumber, formatPrice, initials } from "@/lib/format";
import { cn } from "@/lib/utils";
import { ProjectMediaButtons } from "./project-media";
import { ShareProjectButton } from "./share-project";
import { SaveIconButton } from "@/features/properties/detail/save-actions";
import type { Project, ProjectConfiguration } from "@/types/models";
import { shortInr } from "./detail/v1-ui";

/** rezide.in's configurations table on a project card: area, sale and rent range per configuration. */
export function ConfigurationTable({ id, rows }: { id: string; rows: ProjectConfiguration[] }) {
  const range = (min: number | undefined, max: number | undefined, prefix: string, joiner: string) =>
    min && max ? `${prefix}${shortInr(min)} - ${joiner}${shortInr(max)}` : "-";
  return (
    // Above the card's stretched link, so the table can be read and selected without opening the project.
    <div id={id} className="relative z-10 mt-2 w-full overflow-x-auto">
      <table className="m-auto w-full border-collapse border border-[#F3F0F0] text-left">
        <thead>
          <tr className="border-b bg-gray-50 text-xs lg:text-sm">
            {["Config.", "Carpet Area", "Sale Range", "Rent Range"].map((h) => (
              <th key={h} scope="col" className="h-10 px-2 align-middle text-xs font-semibold whitespace-nowrap text-[#242424] lg:text-sm">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.bhk} className="border-b border-gray-200 odd:bg-white even:bg-[#f8f8fa]">
              <td className="p-2 text-xs whitespace-nowrap lg:text-sm">{r.bhk}</td>
              <td className="p-2 text-xs whitespace-nowrap lg:text-sm">{r.areaMin && r.areaMax ? `${r.areaMin} - ${r.areaMax}` : "-"}</td>
              <td className="p-2 text-xs whitespace-nowrap lg:text-sm">{range(r.saleMin, r.saleMax, "₹", "₹")}</td>
              <td className="p-2 text-xs whitespace-nowrap lg:text-sm">{range(r.rentMin, r.rentMax, "Rs ", "")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The project's page, at its SEO URL (src/lib/project-url.ts). */
export const projectHref = (p: ProjectLinkable) => projectPath(p);

export const statusTone = (s: Project["status"]) =>
  s === "rtm" ? "bg-rez-timber-tint text-rez-full-white" : s === "nl" ? "bg-rez-mocaccino text-black" : "bg-black text-rez-full-white";

/** rezide.in's footer badge colours per status (New Launch falls back to its green, as there). */
const STATUS_GRADIENT: Record<Project["status"], string> = {
  rtm: "from-[#2ECC71] to-[#17A855]",
  uc: "from-[#5D6D7E] to-[#3E5063]",
  nl: "from-[#2ECC71] to-[#17A855]",
};

/** The card's grey round action buttons; smaller on phones, where they sit on the photo. */
// rezide.in's size: a 36px circle with a 16px icon (smaller on phones).
const ACTION = "size-9 rounded-full bg-gray-50 p-2 text-gray-500 hover:text-black [&_svg]:size-4 max-sm:size-7 max-sm:p-1.5";

/** Wide project card (prototype "project mode" layout). */
/** A backend upload's logo, through this site's /api/files (which sends the right image type); other URLs as they are. */
export function logoSrc(url: string): string {
  const key = url.match(/\/v1\/admin\/file\/upload\/([a-f0-9]{16,64})$/i)?.[1];
  return key ? `/api/files/${key}` : url;
}

export function ProjectLogoBadge({ project }: { project: Pick<Project, "developerLogo" | "developer"> }) {
  const src = project.developerLogo ? logoSrc(project.developerLogo) : undefined;
  const [failedSrc, setFailedSrc] = useState<string>();
  return (
    <span className="pointer-events-none absolute top-3 left-3 flex size-11 items-center justify-center overflow-hidden rounded-full border border-rez-smoke bg-white text-[13px] font-bold max-sm:top-2 max-sm:left-2 max-sm:size-10">
      {src && src !== failedSrc ? (
        <Image src={src} alt={`${project.developer} logo`} width={44} height={44} unoptimized className="size-full object-contain" onError={() => setFailedSrc(src)} />
      ) : initials(project.developer)}
    </span>
  );
}

/** A detail row (Project Size, Configurations, Amenities): from tablets, a round icon beside its label and value. */
const ROW = "grid grid-cols-1 gap-y-1 border-t border-rez-smoke py-3 md:grid-cols-[2.25rem_minmax(0,1fr)] md:gap-x-5";
/** The row's round icon (36px, with a 20px glyph), shown from tablets, centred on its label and value. */
const ROW_ICON = "hidden size-9 items-center justify-center self-center rounded-full bg-rez-cloud md:row-span-2 md:flex";

/** Sizes for a card whose sizes follow the screen width (the project search): full size on big monitors, a bit smaller on laptops. */
const FLUID = {
  grid: "xl:grid-cols-[clamp(236px,15.6vw,300px)_minmax(0,1fr)_clamp(228px,14.9vw,260px)] sm:gap-[clamp(18px,1.37vw,24px)] sm:p-[clamp(16px,1.15vw,20px)] short:py-3",
  title: "sm:text-[clamp(20px,1.37vw,24px)]",
  value: "sm:text-[clamp(15px,0.92vw,16px)]",
  range: "text-[clamp(16px,0.97vw,17px)]",
  /** Secondary text (developer · locality, badges, RERA, buttons): the size of the page's controls and "Showing" line. */
  meta: "sm:text-[clamp(14px,0.86vw,15px)]",
  /** Field labels and captions: 13px, like the page's chips and "Details". */
  label: "sm:text-[13px]",
  button: "sm:px-[clamp(28px,2.29vw,40px)] sm:text-[clamp(14px,0.86vw,15px)] short:h-9",
  /** Tighter rows on laptops (tighter still on short windows), so the whole first card fits on the first screen. */
  // Vertical gaps only: the space beside the round icon (ROW's gap-x) stays as it is.
  row: "sm:gap-y-1 sm:py-[clamp(7px,0.62vw,12px)] short:gap-y-0.5 short:py-1.5",
  body: "sm:gap-[clamp(10px,0.83vw,16px)] short:gap-2",
  footer: "sm:py-[clamp(10px,0.83vw,16px)] short:py-2",
  photo: "short:aspect-[16/10]",
  media: "short:[&_button>span:first-child]:h-10 short:[&_svg]:size-8 sm:[&_button>span+span]:text-[13px]",
};

export function ProjectCard({ project: p, priority, fluid = false }: { project: Project; priority?: boolean; fluid?: boolean }) {
  // rezide.in's "Details": the per-configuration table, opened from the Configurations row or the side panel.
  const [configOpen, setConfigOpen] = useState(false);
  const tableId = useId();
  const ranges = p.configurationPlans ?? [];
  const hasRanges = ranges.length > 0;
  // No video and no 360 tour: no buttons under the photo.
  const noMedia = !p.videoUrl && !p.vrTourUrl;
  /** "₹18.21 L – ₹29.42 L", or null when the project has no rent range (the backend sends 0 for none). */
  const currencyLabel = (label: string) => /^₹/.test(label) ? label : `₹ ${label}`;
  const areaRange = p.areaRangeLabel ? formatAreaNumber(p.areaRangeLabel) : p.areaMin > 0 && p.areaMax > 0
    ? `${formatAreaNumber(p.areaMin)} – ${formatAreaNumber(p.areaMax)} sq ft` : null;
  const saleRange = p.saleRangeLabel ? currencyLabel(p.saleRangeLabel) : p.priceFrom > 0 && p.priceTo > 0
    ? `${formatPrice(p.priceFrom, { compact: true })} – ${formatPrice(p.priceTo, { compact: true })}` : null;
  const rentRange = p.rentRangeLabel ? currencyLabel(p.rentRangeLabel) : p.rentFrom && p.rentTo
    ? `${formatPrice(p.rentFrom, { compact: true })} – ${formatPrice(p.rentTo, { compact: true })}` : null;
  const hasRent = rentRange !== null;
  // The photo fills its column, so it would grow with the table: keep the height it had before opening.
  const photoRef = useRef<HTMLDivElement>(null);
  const [photoHeight, setPhotoHeight] = useState<number>();
  const toggle = () => {
    setPhotoHeight(configOpen ? undefined : photoRef.current?.offsetHeight || undefined);
    setConfigOpen(!configOpen);
  };
  // "17 Acres • 13 Towers • 2,632 Units", as on rezide.in (singular for 1).
  const sizeParts = [
    p.acres ? `${p.acres} ${p.acres === 1 ? "Acre" : "Acres"}` : "",
    p.towers ? `${p.towers} ${p.towers === 1 ? "Tower" : "Towers"}` : "",
    p.units ? `${p.units} ${p.units === 1 ? "Unit" : "Units"}` : "",
  ].filter(Boolean);
  return (
    <article className="relative flex flex-col overflow-hidden rounded-xl border border-rez-smoke bg-white transition-shadow hover:shadow-rez-md">
      <div
        className={cn(
          "grid grid-cols-1 gap-6 p-5 max-sm:gap-0 max-sm:p-0 md:grid-cols-[calc(240px*var(--property-space-scale,1))_minmax(0,1fr)] lg:grid-cols-[calc(220px*var(--property-space-scale,1))_minmax(0,1fr)_calc(220px*var(--property-space-scale,1))] xl:grid-cols-[calc(300px*var(--property-space-scale,1))_minmax(0,1fr)_calc(260px*var(--property-space-scale,1))]",
          fluid && FLUID.grid,
        )}
      >
        <div className="flex min-w-0 flex-col gap-2 max-sm:gap-0">
        {/* Above the card's stretched link, so the photo arrows and dots work (rezide.in shows up to 5 photos).
            Phones, as rezide.in: a full-width darkened photo (swipe to change it), no arrows or dots. */}
        <div
          ref={photoRef}
          style={photoHeight ? ({ "--photo-h": `${photoHeight}px` } as CSSProperties) : undefined}
          className={cn(
            "relative z-10 aspect-[4/3] overflow-hidden rounded-lg bg-rez-cloud max-sm:aspect-auto max-sm:h-[15.5rem] max-sm:rounded-t-xl max-sm:rounded-b-2xl max-sm:[&_button]:hidden",
            // As the old site: with no video or 360 tour under it, the photo fills its column's height
            // (held at that height while the configuration table is open).
            noMedia ? (photoHeight ? "sm:aspect-auto sm:h-(--photo-h)" : "sm:aspect-auto sm:min-h-[180px] sm:flex-1") : fluid && FLUID.photo,
          )}
        >
          {/* As the old site: the arrows show while the photo is hovered, only → on the first photo,
              and → on the last photo opens the project. They sit a little below the middle so they
              clear the builder logo above. */}
          <Viewer key={p.id} images={p.images.slice(0, 5)} label={p.name} cardHref={projectHref(p)} priority={priority} dots arrowClassName="top-[calc(50%+14px)]" />
          <span aria-hidden className="pointer-events-none absolute inset-0 bg-black/40 sm:hidden" />
          {/* Phones, as rezide.in: Sale Range bottom-left and Rent Range bottom-right on the photo
              (both a little smaller when they share the row, so they fit side by side). */}
          {(p.priceFrom > 0 || hasRent) && (
            <span className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-wrap items-end justify-between gap-x-3 gap-y-1 text-white sm:hidden">
              {p.priceFrom > 0 && (
                <span className="flex flex-col">
                  <span className="text-sm text-gray-100">Sale Range</span>
                  <span className={cn("font-semibold whitespace-nowrap", hasRent ? "text-sm" : "text-base")}>
                    {formatPrice(p.priceFrom, { compact: true })} – {formatPrice(p.priceTo, { compact: true })}
                  </span>
                </span>
              )}
              {hasRent && (
                <span className="ml-auto flex flex-col text-right">
                  <span className="text-sm text-gray-100">Rent Range</span>
                  <span className="text-sm font-semibold whitespace-nowrap">
                    {rentRange}
                  </span>
                </span>
              )}
            </span>
          )}
          <ProjectLogoBadge project={p} />
        </div>
        {/* rezide.in's video and 360 buttons under the photo. */}
        <ProjectMediaButtons project={p} className={cn("max-sm:px-2 max-sm:pt-2", fluid && FLUID.media)} />
        </div>
        <div className={cn("flex min-w-0 flex-col gap-4 max-sm:gap-3 max-sm:px-4 max-sm:pt-4", fluid && FLUID.body)}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <h3 className={cn("text-2xl leading-tight font-semibold tracking-[-0.01em] max-sm:text-lg", fluid && FLUID.title)}>
                {/* Only the name opens the project; the rest of the card isn't a link. */}
                <Link href={projectHref(p)}>
                  {p.name}
                </Link>
              </h3>
              <span className={cn("text-sm text-rez-graphite max-sm:text-xs max-sm:font-medium", fluid && FLUID.meta)}>
                {p.developer ? (
                  // Opens the developer's page (found from the project when clicked), as on rezide.in.
                  // A plain <a>, not <Link>: nothing is prefetched, the lookup runs only on a click.
                  // nofollow: crawlers don't spend a backend lookup per card (developer pages list theirs).
                  <a
                    href={`/api/projects/${encodeURIComponent(p.id)}/developer?${new URLSearchParams({ name: p.developer, city: p.city })}`}
                    rel="nofollow"
                    className="hover:text-black hover:underline underline-offset-4"
                  >
                    {p.developer}
                  </a>
                ) : null}{" "}
                {/* As rezide.in: "locality, sub-region"; the city when there's no other sub-region to name. */}
                · {projectPlace(p)}
              </span>
              <MobileStatusLine project={p} />
            </div>
            {/* rezide.in's card actions: Shortlist · Compare · Share, as light grey circles (small, on the photo, on phones). */}
            <div className="relative z-20 flex flex-none gap-4 max-sm:absolute max-sm:top-2 max-sm:right-2 max-sm:gap-3">
              <SaveIconButton
                list="shortlist"
                kind="project"
                id={p.id}
                title={p.name}
                className={cn(ACTION, "aria-pressed:text-red-500")}
              />
              <SaveIconButton
                list="compare"
                kind="project"
                id={p.id}
                title={p.name}
                className={cn(ACTION, "aria-pressed:text-green-500 aria-pressed:[&_svg]:fill-green-500")}
              />
              {/* rezide.in's "Share this project" popup (Copy Link · Email · Whatsapp). */}
              <ShareProjectButton project={p} className={ACTION} />
            </div>
          </div>
          {/* Rows with a round icon (laptop and up). Phones, as rezide.in: a grey label over a bold value underlined by a hairline. */}
          <dl className="flex flex-col max-sm:gap-4 max-sm:pb-4">
            <div className={cn(ROW, "max-sm:border-t-0 max-sm:py-0", fluid && FLUID.row)}>
              <span aria-hidden className={ROW_ICON}>
                <Building className="size-5" strokeWidth={2} />
              </span>
              <dt className={cn("text-sm text-rez-graphite", fluid && FLUID.label)}>Project Size</dt>
              <dd className={cn("flex flex-wrap items-center gap-x-4 text-base leading-snug text-black max-sm:border-b max-sm:border-rez-smoke max-sm:pb-1 max-sm:text-sm max-sm:font-semibold", fluid && FLUID.value)}>
                {sizeParts.length
                  ? sizeParts.map((part, i) => (
                      <Fragment key={part}>
                        {i > 0 && (
                          <span aria-hidden className="text-xs">
                            •
                          </span>
                        )}
                        <span>{part}</span>
                      </Fragment>
                    ))
                  : "NA"}
              </dd>
            </div>
            <div className={cn(ROW, "max-sm:border-t-0 max-sm:py-0", fluid && FLUID.row)}>
              <span aria-hidden className={ROW_ICON}>
                <LayoutGrid className="size-5" strokeWidth={2} />
              </span>
              <dt className={cn("flex items-center gap-4 text-sm text-rez-graphite", fluid && FLUID.label)}>
                Configurations
                {hasRanges && (
                  <button
                    type="button"
                    onClick={toggle}
                    aria-expanded={configOpen}
                    aria-controls={tableId}
                    aria-label={configOpen ? "Hide configuration details" : "Show configuration details"}
                    // Phones open the "Price and Area Range" sheet from the ⓘ instead.
                    className="relative z-10 -m-1 rounded p-1 max-sm:hidden text-black hover:bg-black/[0.06] focus-visible:ring-2 focus-visible:ring-black focus-visible:outline-none"
                  >
                    {configOpen ? <ChevronUp className="size-4" aria-hidden /> : <ChevronDown className="size-4" aria-hidden />}
                  </button>
                )}
              </dt>
              <dd className={cn("text-base leading-snug text-black max-sm:border-b max-sm:border-rez-smoke max-sm:pb-1 max-sm:text-sm max-sm:font-semibold", fluid && FLUID.value)}>
                {configOpen && hasRanges ? (
                  <ConfigurationTable id={tableId} rows={ranges} />
                ) : (
                  <span className="max-sm:flex max-sm:min-w-0 max-sm:items-center max-sm:gap-2">
                    <span className="max-sm:flex max-sm:min-w-0 max-sm:items-baseline max-sm:gap-1 max-[359px]:text-xs">
                      <span className="max-sm:truncate" title={p.configurations}>{p.configurations}</span>
                      {p.areaMin > 0 && <span className="shrink-0 whitespace-nowrap sm:hidden">· {formatAreaNumber(p.areaMin)} – {formatAreaNumber(p.areaMax)} sq ft</span>}
                    </span>
                    {/* Phones, as rezide.in: the ⓘ opens the configurations' price and area ranges. */}
                    {hasRanges && (
                      <span className="shrink-0 sm:hidden">
                        <ConfigurationRangeSheet projectName={p.name} rows={ranges} />
                      </span>
                    )}
                  </span>
                )}
              </dd>
            </div>
            <div className={cn(ROW, "max-sm:hidden", fluid && FLUID.row)}>
              <span aria-hidden className={ROW_ICON}>
                <House className="size-5" strokeWidth={2} />
              </span>
              <dt className={cn("text-sm text-rez-graphite", fluid && FLUID.label)}>Amenities</dt>
              <dd className={cn("text-base leading-snug text-black", fluid && FLUID.value)}>{p.amenities.slice(0, 2).join(" · ") + (p.amenities.length > 2 ? ` +${p.amenities.length - 2}` : "")}</dd>
            </div>
          </dl>
        </div>
        {/* Phones show the sale range on the photo and the area under Configurations, as rezide.in does.
            Hidden below 1024px (tablets too), where it would sit below as a full-width row; the per-BHK table still opens from Configurations. */}
        <div className={cn("flex flex-col justify-center gap-4 rounded-lg bg-rez-cloud p-5 text-center max-lg:hidden lg:col-span-1 lg:max-xl:p-4", fluid && "p-[clamp(16px,1.15vw,20px)]")}>
          {areaRange && <div className="flex flex-col gap-1.5">
            <span className={cn("text-xs text-rez-graphite", fluid && FLUID.label)}>Area range</span>
            <span className={cn("text-[max(12px,calc(17px*var(--property-type-scale,1)))] font-bold", fluid && FLUID.range)}>
              {areaRange}
            </span>
          </div>}
          {saleRange && (
            <div className="flex flex-col gap-1.5">
              <span className={cn("text-xs text-rez-graphite", fluid && FLUID.label)}>Sale range</span>
              <span className={cn("text-[max(12px,calc(17px*var(--property-type-scale,1)))] font-bold", fluid && FLUID.range)}>
                {saleRange}
              </span>
              {p.ratePerSqft > 0 && <span className={cn("text-xs text-rez-graphite", fluid && FLUID.label)}>(Rs {formatNumber(p.ratePerSqft)}/- psf)</span>}
            </div>
          )}
          {/* As rezide.in: the project's rent range under its price, only when the backend has one (it sends 0 for none). */}
          {hasRent ? (
            <div className="flex flex-col gap-1.5">
              <span className={cn("text-xs text-rez-graphite", fluid && FLUID.label)}>Rent range</span>
              <span className={cn("text-[max(12px,calc(17px*var(--property-type-scale,1)))] font-bold", fluid && FLUID.range)}>
                {rentRange}
              </span>
              {!!p.rentalYield && <span className={cn("text-xs text-rez-graphite", fluid && FLUID.label)}>(Rental Yield: {p.rentalYield}%)</span>}
            </div>
          ) : null}
          {hasRanges && (
            <button
              type="button"
              onClick={toggle}
              aria-expanded={configOpen}
              aria-controls={tableId}
              className="relative z-10 self-center py-1 text-[13px] font-bold tracking-[0.08em] uppercase underline underline-offset-4 hover:text-rez-mocaccino-ink"
            >
              {configOpen ? "Hide Details" : "Details"}
              <span className="sr-only"> of {p.name}&apos;s configurations</span>
            </button>
          )}
        </div>
      </div>
      <ProjectCardFooter project={p} fluid={fluid} />
    </article>
  );
}

/** A status / possession badge. */
const BADGE = "inline-block rounded-lg bg-gradient-to-r px-4 py-1 text-sm font-medium text-white shadow-sm";

/** "Possession Dec 2027" / "Completed Dec 2020" → "Dec 2027" (rezide.in shows only the date), and the RERA ids. */
function statusInfo(p: Project) {
  const possessionDate = /^(Possession|Completed) (.+)$/.exec(p.possessionLabel)?.[2];
  const reraIds = p.reraIds ?? (p.reraId && !/^na$/i.test(p.reraId) ? [p.reraId] : []);
  return { possessionDate, reraIds };
}

/**
 * Phones only: rezide.in's "Ready to Move | Completed: Dec '23 | RERA ⓘ" line under the name.
 * The RERA ids open on tap (a hover tooltip can't), in rezide.in's black popover.
 */
export function MobileStatusLine({ project: p, related = false }: { project: Project; related?: boolean }) {
  const { possessionDate, reraIds } = statusInfo(p);
  // "Dec 2023" → "Dec '23".
  const shortDate = possessionDate?.replace(/ (\d{2})(\d{2})$/, " '$2");
  const bar = <span aria-hidden className="h-3.5 shrink-0 border-l border-gray-300" />;
  return (
    <p className={cn("mt-2.5 flex items-center gap-1.5 whitespace-nowrap text-[clamp(10px,2.9vw,12px)] font-medium text-[#0E0E0E] max-[359px]:gap-1", related ? "flex-wrap" : "sm:hidden")}>
      <span>{PROJECT_STATUS_LABEL[p.status]}</span>
      {shortDate && (
        <>
          {bar}
          <span>
            {p.status === "rtm" ? "Completed" : "Possession"}: {shortDate}
          </span>
        </>
      )}
      {reraIds.length > 0 && (
        <>
          {bar}
          <span className="relative z-10 flex shrink-0 items-center gap-1">
            RERA
            <Popover>
              <PopoverTrigger asChild>
                <button type="button" aria-label={`Show RERA ids of ${p.name}`} className="-m-1 rounded-full p-1 focus-visible:ring-2 focus-visible:ring-black focus-visible:outline-none">
                  <Info className="size-4" aria-hidden />
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-auto max-w-[80vw] rounded-lg bg-black text-white ring-0">{reraIds.join(", ")}</PopoverContent>
            </Popover>
          </span>
        </>
      )}
    </p>
  );
}

/** rezide.in's project card footer: status and possession badges, RERA ids in a tooltip, Brochure and Contact. */
export function ProjectCardFooter({ project: p, backendBadges = false, fluid = false, related = false }: { project: Project; backendBadges?: boolean; fluid?: boolean; related?: boolean }) {
  const { possessionDate: labelDate, reraIds } = statusInfo(p);
  const statusLabel = backendBadges ? p.backendStatus?.trim() : PROJECT_STATUS_LABEL[p.status];
  const parsedDate = p.possessionDate?.trim() ? new Date(p.possessionDate) : null;
  const possessionDate = backendBadges ? (parsedDate && Number.isFinite(parsedDate.getTime()) ? parsedDate.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }) : undefined) : labelDate;
  return (
  <div className={cn("relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-gray-300 bg-gray-100 p-4 max-sm:p-3", fluid && FLUID.footer)}>
    {/* Phones show this as a text line under the name instead (MobileStatusLine), as rezide.in does. */}
    <div className={cn("flex flex-wrap items-center gap-4 max-sm:hidden", related && "max-[992px]:hidden")}>
      {statusLabel && <span className={cn(BADGE, backendBadges ? "rounded-[6px] from-[#2ECC71] to-[#17A855]" : STATUS_GRADIENT[p.status], fluid && FLUID.meta)}>
        {statusLabel}
      </span>}
      {possessionDate && (
        <>
          {statusLabel && <span aria-hidden className="h-6 border border-gray-300" />}
          <span className={cn(BADGE, backendBadges ? "rounded-[6px] from-[#2ECC71] to-[#17A855]" : STATUS_GRADIENT[p.status], fluid && FLUID.meta)}>
            <span className="sr-only">{p.status === "rtm" ? "Completed " : "Possession "}</span>
            {possessionDate}
          </span>
        </>
      )}
      {reraIds.length > 0 && (
        <>
          <span aria-hidden className="h-6 border border-gray-300" />
          <span className={cn("flex items-center gap-2 text-base font-medium", fluid && FLUID.meta)}>
            RERA
            <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <button type="button" aria-label={`RERA ids of ${p.name}`} className="rounded-full focus-visible:ring-2 focus-visible:ring-black focus-visible:outline-none">
                  <Info className="size-4" aria-hidden />
                </button>
              </TooltipTrigger>
              <TooltipContent>{reraIds.join(", ")}</TooltipContent>
            </Tooltip>
            </TooltipProvider>
          </span>
        </>   
      )}
    </div>
    <div className={cn("flex items-center gap-4 max-sm:w-full max-sm:gap-2 max-sm:[&>*]:flex-1", related && "max-[992px]:w-full max-[992px]:[&>*]:flex-1")}>
      <ProjectBrochureButton
        variant="outline"
        className={cn("h-10 rounded-md border-black bg-white px-10 text-black hover:bg-white max-sm:w-full max-sm:px-3", fluid && FLUID.button)}
        projectId={p.id}
        brochureId={p.projectBrochureId}
        icon={<Download className="size-4" aria-hidden />}
      />
      <ProjectContactButton project={p} className={cn("h-10 rounded-md px-10 max-sm:w-full max-sm:px-3", fluid && FLUID.button)} />
    </div>
  </div>
  );
}

/** The card's "Contact": rezide.in's Contact Builder form, as the project page's "About developer" opens it. */
function ProjectContactButton({ project: p, className }: { project: Project; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className={className} onClick={() => setOpen(true)} aria-haspopup="dialog">
        <Phone className="size-4" aria-hidden /> Contact
      </Button>
      <ContactBuilderDialog
        open={open}
        onOpenChange={setOpen}
        project={p}
        developerName={p.developerProfile?.name || p.developer}
        developerId={p.developerProfile?.id}
      />
    </>
  );
}
