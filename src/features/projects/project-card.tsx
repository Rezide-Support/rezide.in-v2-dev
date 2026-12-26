"use client";

import Image from "next/image";
import Link from "next/link";
import { Fragment, useId, useState } from "react";
import { Building, ChevronDown, ChevronUp, Download, House, Info, LayoutGrid, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { ProjectBrochureButton } from "./project-file-buttons";
import { ConfigurationRangeSheet } from "./configuration-range-sheet";
import { projectPlace } from "./project-place";
import { ContactBuilderDialog, preloadContactBuilder } from "./detail/contact-builder";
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
const ACTION = "size-9 rounded-full bg-gray-50 p-2 text-gray-500 hover:text-black [&_svg]:size-4 max-[992px]:size-6 max-[992px]:p-1 [&_svg]:max-[992px]:size-3.5";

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
    <span className="pointer-events-none absolute top-2 left-2 flex size-12 items-center justify-center overflow-hidden rounded-full border border-rez-smoke bg-white text-[13px] font-bold max-[992px]:top-2 max-[992px]:left-2 max-[992px]:size-10">
      {src && src !== failedSrc ? (
        <Image src={src} alt={`${project.developer} logo`} width={44} height={44} unoptimized className="size-full object-contain" onError={() => setFailedSrc(src)} />
      ) : initials(project.developer)}
    </span>
  );
}

/** A detail row (Project Size, Configurations, Amenities): from tablets, a round icon beside its label and value. */
const ROW = "grid grid-cols-1 gap-y-1 border-t border-rez-smoke py-3 min-[992px]:grid-cols-[2.25rem_minmax(0,1fr)] min-[992px]:gap-x-5";
/** The row's round icon (36px, with a 20px glyph), shown from tablets, centred on its label and value. */
const ROW_ICON = "hidden size-9 items-center justify-center self-center rounded-full bg-rez-cloud min-[992px]:row-span-2 min-[992px]:flex";

/** Sizes for a card whose sizes follow the screen width (the project search): full size on big monitors, a bit smaller on laptops. */
const FLUID = {
  title: "min-[992px]:text-[clamp(20px,1.37vw,24px)]",
  value: "min-[992px]:text-[clamp(15px,0.92vw,16px)]",
  /** Secondary text (developer · locality, badges, RERA, buttons): the size of the page's controls and "Showing" line. */
  meta: "min-[992px]:text-[clamp(14px,0.86vw,15px)]",
  /** Field labels and captions: 13px, like the page's chips and "Details". */
  label: "min-[992px]:text-[13px]",
  button: "min-[992px]:px-[clamp(28px,2.29vw,40px)] sm:text-[clamp(14px,0.86vw,15px)] short:h-9",
  /** Tighter rows on laptops (tighter still on short windows), so the whole first card fits on the first screen. */
  // Vertical gaps only: the space beside the round icon (ROW's gap-x) stays as it is.
  row: "min-[992px]:gap-y-1 min-[992px]:py-[clamp(7px,0.62vw,12px)] min-[992px]:short:py-1.5",
  body: "min-[992px]:gap-[clamp(10px,0.83vw,16px)] min-[992px]:short:gap-2",
};

export const PROJECT_CARD_PHOTO = "relative isolate z-10 h-[248px] overflow-hidden rounded-t-xl rounded-b-2xl bg-rez-cloud min-[992px]:rounded-lg max-[992px]:[&_[aria-roledescription=carousel]_button]:hidden";

export const PROJECT_CARD_METRICS = "hidden min-w-0 flex-col items-center justify-center gap-4 rounded-lg bg-rez-cloud px-2 py-8 text-center min-[992px]:col-span-2 min-[992px]:flex";

export function ProjectPhotoRanges({ project, sale, rent }: { project: Project; sale: string | null; rent: string | null }) {
  return (
    <div className="pointer-events-none absolute inset-0 bg-black/40 min-[992px]:hidden">
      <div className="absolute inset-x-2 top-[12.2rem] flex items-start justify-between gap-2">
        {([["sale", "Sale Range", sale], ["rent", "Rent Range", rent]] as const).map(([kind, label, value]) => value && (
          <ConfigurationRangeSheet key={kind} projectName={project.name} rows={project.configurationPlans ?? []} initialKind={kind} trigger={
            <button type="button" className="pointer-events-auto min-w-0 text-left text-white last:not-first:text-right">
              <span className="block text-sm text-gray-100">{label}</span>
              <span className="block text-base font-semibold leading-tight">{value}</span>
            </button>
          } />
        ))}
      </div>
    </div>
  );
}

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
  const toggle = () => setConfigOpen((open) => !open);
  // "17 Acres • 13 Towers • 2,632 Units", as on rezide.in (singular for 1).
  const sizeParts = [
    p.acres ? `${p.acres} ${p.acres === 1 ? "Acre" : "Acres"}` : "",
    p.towers ? `${p.towers} ${p.towers === 1 ? "Tower" : "Towers"}` : "",
    p.units ? `${p.units} ${p.units === 1 ? "Unit" : "Units"}` : "",
  ].filter(Boolean);
  return (
    <article className="relative flex flex-col overflow-hidden rounded-xl border border-rez-smoke bg-white transition-shadow hover:shadow-rez-md">
      <div className="grid grid-cols-1 min-[992px]:grid-cols-12 min-[992px]:gap-6 min-[992px]:p-4">
        <div className="flex min-w-0 flex-col gap-2 max-[992px]:gap-0 min-[992px]:col-span-3">
        {/* Above the card's stretched link, so the photo arrows and dots work (rezide.in shows up to 5 photos).
            Phones, as rezide.in: a full-width darkened photo (swipe to change it), no arrows or dots. */}
        <div className={cn(PROJECT_CARD_PHOTO, noMedia ? "min-[992px]:h-[300px]" : "min-[992px]:h-[200px]")}>
          {/* As the old site: the arrows show while the photo is hovered, only → on the first photo,
              and → on the last photo opens the project. They sit a little below the middle so they
              clear the builder logo above. */}
          <Viewer key={p.id} images={p.images.slice(0, 5)} label={p.name} cardHref={projectHref(p)} priority={priority} dots arrowClassName="top-[calc(50%+14px)]" />
          <ProjectPhotoRanges project={p} sale={saleRange} rent={rentRange} />
          <ProjectLogoBadge project={p} />
        </div>
        {/* rezide.in's video and 360 buttons under the photo. */}
        <ProjectMediaButtons project={p} className="max-[992px]:px-2 max-[992px]:pt-2" />
        </div>
        <div className={cn("flex min-w-0 flex-col gap-4 min-[992px]:col-span-7 max-[992px]:px-4 max-[992px]:pt-4", fluid && FLUID.body)}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <h3 className={cn("text-2xl leading-tight font-semibold tracking-[-0.01em] max-[992px]:text-lg", fluid && FLUID.title)}>
                {/* Only the name opens the project; the rest of the card isn't a link. */}
                <Link href={projectHref(p)}>
                  {p.name}
                </Link>
              </h3>
              <span className={cn("text-sm text-rez-graphite max-[992px]:text-xs max-[992px]:font-medium", fluid && FLUID.meta)}>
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
            <div className="relative z-20 flex flex-none gap-4 max-[992px]:absolute max-[992px]:top-2 max-[992px]:right-2 max-[992px]:gap-3">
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
          <dl className="flex flex-col max-[992px]:gap-4 max-[992px]:pb-4">
            <div className={cn(ROW, "max-[992px]:border-t-0 max-[992px]:py-0", fluid && FLUID.row)}>
              <span aria-hidden className={ROW_ICON}>
                <Building className="size-5" strokeWidth={2} />
              </span>
              <dt className={cn("text-sm text-rez-graphite", fluid && FLUID.label)}>Project Size</dt>
              <dd className={cn("flex flex-wrap items-center gap-x-4 text-base leading-snug text-black max-[992px]:border-b max-[992px]:border-rez-smoke max-[992px]:pb-1 max-[992px]:text-sm max-[992px]:font-semibold", fluid && FLUID.value)}>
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
            <div className={cn(ROW, "max-[992px]:border-t-0 max-[992px]:py-0", fluid && FLUID.row)}>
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
                    className="relative z-10 -m-1 rounded p-1 max-[992px]:hidden text-black hover:bg-black/[0.06] focus-visible:ring-2 focus-visible:ring-black focus-visible:outline-none"
                  >
                    {configOpen ? <ChevronUp className="size-4" aria-hidden /> : <ChevronDown className="size-4" aria-hidden />}
                  </button>
                )}
              </dt>
              <dd className={cn("text-base leading-snug text-black max-[992px]:border-b max-[992px]:border-rez-smoke max-[992px]:pb-1 max-[992px]:text-sm max-[992px]:font-semibold", fluid && FLUID.value)}>
                {configOpen && hasRanges ? (
                  <ConfigurationTable id={tableId} rows={ranges} />
                ) : (
                  <span className="max-[992px]:flex max-[992px]:min-w-0 max-[992px]:items-center max-[992px]:gap-2">
                    <span className="max-[992px]:flex max-[992px]:min-w-0 max-[992px]:flex-wrap max-[992px]:items-baseline max-[992px]:gap-1 max-[359px]:text-xs">
                      <span title={p.configurations}>{p.configurations}</span>
                      {p.areaMin > 0 && <span className="shrink-0 whitespace-nowrap min-[992px]:hidden">· {formatAreaNumber(p.areaMin)} – {formatAreaNumber(p.areaMax)} sq ft</span>}
                    </span>
                    {/* Phones, as rezide.in: the ⓘ opens the configurations' price and area ranges. */}
                    {hasRanges && (
                      <span className="shrink-0 min-[992px]:hidden">
                        <ConfigurationRangeSheet projectName={p.name} rows={ranges} />
                      </span>
                    )}
                  </span>
                )}
              </dd>
            </div>
            <div className={cn(ROW, "max-[992px]:hidden", fluid && FLUID.row)}>
              <span aria-hidden className={ROW_ICON}>
                <House className="size-5" strokeWidth={2} />
              </span>
              <dt className={cn("text-sm text-rez-graphite", fluid && FLUID.label)}>Amenities</dt>
              <dd className={cn("text-base leading-snug text-black", fluid && FLUID.value)}>{p.amenities.slice(0, 2).join(" · ") + (p.amenities.length > 2 ? ` +${p.amenities.length - 2}` : "")}</dd>
            </div>
          </dl>
        </div>
        <div role="region" aria-label="Project metrics" className={PROJECT_CARD_METRICS}>
          {areaRange && <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-rez-graphite">Area range</span>
            <span className="text-lg font-semibold">
              {areaRange}
            </span>
          </div>}
          {saleRange && (
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-rez-graphite">Sale range</span>
              <span className="text-lg font-semibold">
                {saleRange}
              </span>
              {p.ratePerSqft > 0 && <span className="text-xs text-rez-graphite">(Rs {formatNumber(p.ratePerSqft)}/- psf)</span>}
            </div>
          )}
          {/* As rezide.in: the project's rent range under its price, only when the backend has one (it sends 0 for none). */}
          {hasRent ? (
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold text-rez-graphite">Rent range</span>
              <span className="text-lg font-semibold">
                {rentRange}
              </span>
              {!!p.rentalYield && <span className="text-xs text-rez-graphite">(Rental Yield: {p.rentalYield}%)</span>}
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
export function MobileStatusLine({ project: p }: { project: Project }) {
  const { possessionDate, reraIds } = statusInfo(p);
  // "Dec 2023" → "Dec '23".
  const shortDate = possessionDate?.replace(/ (\d{2})(\d{2})$/, " '$2");
  const bar = <span aria-hidden className="h-3.5 shrink-0 border-l border-gray-300" />;
  return (
    <p className="mt-2.5 flex flex-wrap items-center gap-1.5 whitespace-nowrap text-xs font-medium text-[#0E0E0E] max-[359px]:gap-1 min-[992px]:hidden">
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
export function ProjectCardFooter({ project: p, backendBadges = false, fluid = false }: { project: Project; backendBadges?: boolean; fluid?: boolean }) {
  const { possessionDate: labelDate, reraIds } = statusInfo(p);
  const statusLabel = backendBadges ? p.backendStatus?.trim() : PROJECT_STATUS_LABEL[p.status];
  const parsedDate = p.possessionDate?.trim() ? new Date(p.possessionDate) : null;
  const possessionDate = backendBadges ? (parsedDate && Number.isFinite(parsedDate.getTime()) ? parsedDate.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }) : undefined) : labelDate;
  return (
  <div className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-gray-300 bg-gray-100 p-4">
    {/* Phones show this as a text line under the name instead (MobileStatusLine), as rezide.in does. */}
    <div className="hidden flex-wrap items-center gap-4 min-[992px]:flex">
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
    <div className="flex min-w-0 items-center gap-2 sm:gap-4 max-[992px]:w-full max-[992px]:[&>*]:flex-1">
      <ProjectBrochureButton
        variant="outline"
        className={cn("h-10 rounded-md border-black bg-white px-10 text-black hover:bg-white max-[992px]:w-full max-[992px]:px-3", fluid && FLUID.button)}
        projectId={p.id}
        brochureId={p.projectBrochureId}
        icon={<Download className="size-4" aria-hidden />}
      />
      <ProjectContactButton project={p} className={cn("h-10 rounded-md px-10 max-[992px]:w-full max-[992px]:px-3", fluid && FLUID.button)} />
    </div>
  </div>
  );
}

/** The card's "Contact": rezide.in's Contact Builder form, as the project page's "About developer" opens it. */
function ProjectContactButton({ project: p, className }: { project: Project; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className={className} onClick={() => setOpen(true)} onPointerEnter={preloadContactBuilder} onFocus={preloadContactBuilder} onPointerDown={preloadContactBuilder} aria-haspopup="dialog">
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
