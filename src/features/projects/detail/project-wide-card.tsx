"use client";

import Image from "next/image";
import { isRezideMediaUrl } from "@/lib/listing-media";
import Link from "next/link";
import { useId, useState } from "react";
import { Building2, ChevronDown, ChevronUp, House, LayoutGrid } from "lucide-react";
import { ConfigurationTable, MobileStatusLine, ProjectCardFooter, ProjectLogoBadge } from "@/features/projects/project-card";
import { ConfigurationRangeSheet } from "@/features/projects/configuration-range-sheet";
import { ProjectMediaButtons } from "@/features/projects/project-media";
import { ShareButton } from "@/features/properties/share-button";
import { Viewer } from "@/features/properties/detail/media-gallery";
import { formatAreaRange, formatPriceRange } from "@/features/properties/detail/format";
import { SaveIconButton } from "@/features/properties/detail/save-actions";
import { formatAreaNumber, formatNumber } from "@/lib/format";
import { projectPath } from "@/lib/project-url";
import { cn } from "@/lib/utils";
import type { Project } from "@/types/models";

function Row({ icon: IconCmp, label, children }: { icon: typeof Building2; label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-4 border-b border-rez-smoke py-3 last:border-b-0">
      <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-rez-cloud">
        <IconCmp className="size-5" strokeWidth={1.5} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[13px] text-rez-graphite">{label}</div>
        <div className="text-[15px]">{children}</div>
      </div>
    </div>
  );
}

/** Wide project card for account activity and the Similar / Nearby rails. */
export function ProjectWideCard({ project: p, similar = false, nearby = false }: { project: Project; similar?: boolean; nearby?: boolean }) {
  const amen = p.amenities.slice(0, 2).join(" · ");
  const extra = p.amenities.length - 2;
  // rezide.in's "Details": the per-configuration table, opened from the Configurations row or the side panel.
  const [configOpen, setConfigOpen] = useState(false);
  const tableId = useId();
  const ranges = p.configurationPlans ?? [];
  const hasRanges = ranges.length > 0;
  const currencyLabel = (label: string) => label.startsWith("₹") ? label : `₹ ${label}`;
  const areaMin = similar ? (hasRanges ? Math.min(...ranges.map((row) => row.areaMin)) : 0) : p.areaMin;
  const areaMax = similar ? (hasRanges ? Math.max(...ranges.map((row) => row.areaMax)) : 0) : p.areaMax;
  const saleMin = similar ? Math.min(...ranges.map((row) => row.saleMin ?? NaN)) : p.priceFrom;
  const saleMax = similar ? Math.max(...ranges.map((row) => row.saleMax ?? NaN)) : p.priceTo;
  const rentMin = similar ? Math.min(...ranges.map((row) => row.rentMin ?? NaN)) : p.rentFrom;
  const rentMax = similar ? Math.max(...ranges.map((row) => row.rentMax ?? NaN)) : p.rentTo;
  const areaRange = !similar && p.areaRangeLabel ? formatAreaNumber(p.areaRangeLabel)
    : areaMin > 0 || areaMax > 0 ? formatAreaRange(areaMin, areaMax)
    : similar ? "N/A" : null;
  const saleRange = !similar && p.saleRangeLabel ? currencyLabel(p.saleRangeLabel)
    : saleMin > 0 && saleMax > 0 ? formatPriceRange(saleMin, saleMax) : null;
  const rentRangeLabel = p.rentRangeLabel ? currencyLabel(p.rentRangeLabel) : null;
  const numericRentRange = (rentMin ?? 0) > 0 && (rentMax ?? 0) > 0 ? formatPriceRange(rentMin, rentMax) : null;
  const rentRange = similar ? numericRentRange ?? rentRangeLabel : rentRangeLabel ?? numericRentRange;
  const related = similar || nearby;
  const href = projectPath(p);
  const projectSize = `${p.acres} ${p.acres === 1 ? "Acre" : "Acres"} · ${p.towers} ${p.towers === 1 ? "Tower" : "Towers"} · ${p.units} ${p.units === 1 ? "Unit" : "Units"}`;
  const toggle = () => setConfigOpen((o) => !o);
  return (
    <article className="flex h-full flex-col overflow-hidden rounded-xl border border-rez-smoke bg-white">
      {related && (
        <div className="min-[992px]:hidden">
          <div className="relative isolate h-[248px] overflow-hidden rounded-t-xl rounded-b-2xl bg-rez-cloud">
            <div className="absolute inset-0 [&_a]:after:pointer-events-none [&_a]:after:absolute [&_a]:after:inset-0 [&_a]:after:bg-black/40">
              <Viewer key={p.id} images={p.images.slice(0, 5)} label={p.name} cardHref={href} />
            </div>
            <div className="absolute inset-0 pointer-events-none [&>span]:top-2 [&>span]:left-2 [&>span]:size-10"><ProjectLogoBadge project={p} /></div>
            <div className="absolute top-2 right-2 flex gap-3 [&_button]:size-6 [&_button]:p-0 [&_svg]:size-3.5!">
              <SaveIconButton list="shortlist" kind="project" id={p.id} title={p.name} />
              <SaveIconButton list="compare" kind="project" id={p.id} title={p.name} />
              <ShareButton iconOnly title={p.name} path={href} className="bg-white text-[#747480] hover:bg-white hover:text-black" />
            </div>
            <div className="absolute inset-x-2 bottom-2 flex items-end justify-between gap-2 empty:hidden">
              {([["sale", "Sale Range", saleRange], ["rent", "Rent Range", rentRange]] as const).map(([kind, label, value]) => value && (
                <ConfigurationRangeSheet key={kind} projectName={p.name} rows={ranges} initialKind={kind} trigger={
                  <button type="button" className="min-w-0 text-left text-white last:not-first:text-right">
                    <span className="block text-sm text-gray-100">{label}</span>
                    <span className="block text-base font-semibold">{value}</span>
                  </button>
                } />
              ))}
            </div>
          </div>
          <ProjectMediaButtons project={p} className="px-4 pt-2" />
          <div className="space-y-4 px-4 py-4">
            <div>
              <h3 className="text-lg font-semibold"><Link href={href}>{p.name}</Link></h3>
              <p className="text-xs font-medium text-rez-graphite">{[p.developer, p.locality, p.city].filter(Boolean).join(", ")}</p>
              <MobileStatusLine project={p} related />
            </div>
            <div className="border-b border-rez-smoke">
              <p className="mb-2 text-sm text-rez-graphite">Project Size</p>
              <p className="text-sm font-semibold">{projectSize}</p>
            </div>
            <div className="border-b border-rez-smoke">
              <p className="mb-2 text-sm text-rez-graphite">Configurations</p>
              <div className="flex items-center justify-between gap-3">
                <p className="min-w-0 text-sm font-semibold">{[p.configurations, areaRange === "N/A" ? null : areaRange].filter(Boolean).join(" · ")}</p>
                {(hasRanges || (areaRange && areaRange !== "N/A")) && <ConfigurationRangeSheet projectName={p.name} rows={ranges} />}
              </div>
            </div>
          </div>
        </div>
      )}
      <div className={cn("grid grid-cols-1 flex-1 gap-5 p-4 md:grid-cols-[260px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)_200px]", related && "max-[992px]:hidden min-[992px]:grid-cols-[minmax(0,3fr)_minmax(0,7fr)_minmax(0,2fr)] min-[992px]:gap-6")}>
        <div className="relative aspect-[4/3] w-full self-start overflow-hidden rounded-lg bg-rez-cloud md:min-h-[240px]">
          <div className="absolute inset-0">
            {related ? (
              <Viewer key={p.id} images={p.images.slice(0, 5)} label={p.name} cardHref={href} cardTarget="_blank" dots />
            ) : (
              <Link href={href} target="_blank" rel="noopener noreferrer" aria-label={`View ${p.name}`} className="absolute inset-0">
                <Image src={p.images[0]} unoptimized={isRezideMediaUrl(p.images[0])} alt={p.name} fill sizes="(min-width: 768px) 300px, 100vw" quality={70} className="object-cover" />
              </Link>
            )}
          </div>
          <ProjectLogoBadge project={p} />
        </div>
        <div className="flex min-w-0 flex-col">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-xl leading-tight font-semibold">
                <Link href={projectPath(p)} target="_blank" rel="noopener noreferrer" className="hover:underline">
                  {p.name}
                </Link>
              </h3>
              <p className="text-sm text-rez-graphite">
                {p.developer} · {p.locality}, {p.city}
              </p>
            </div>
            <div className="flex shrink-0 gap-1 [&_button]:size-9">
              <SaveIconButton list="shortlist" kind="project" id={p.id} title={p.name} />
              <SaveIconButton list="compare" kind="project" id={p.id} title={p.name} />
              <ShareButton iconOnly title={p.name} path={projectPath(p)} className="size-9 border-transparent" />
            </div>
          </div>
          <div className="mt-2">
            <Row icon={Building2} label="Project Size">
              {/* Singular for 1: "1 Tower", "2 Towers". */}
              {projectSize}
            </Row>
            <Row
              icon={LayoutGrid}
              label={
                <span className="flex items-center gap-4">
                  Configurations
                  {hasRanges && (
                    <button
                      type="button"
                      onClick={toggle}
                      aria-expanded={configOpen}
                      aria-controls={tableId}
                      aria-label={configOpen ? "Hide configuration details" : "Show configuration details"}
                      className="-m-1 rounded p-1 text-black hover:bg-black/[0.06] focus-visible:ring-2 focus-visible:ring-black focus-visible:outline-none"
                    >
                      {configOpen ? <ChevronUp className="size-4" aria-hidden /> : <ChevronDown className="size-4" aria-hidden />}
                    </button>
                  )}
                </span>
              }
            >
              {configOpen && hasRanges ? <ConfigurationTable id={tableId} rows={ranges} /> : p.configurations}
            </Row>
            <Row icon={House} label="Amenities">
              {amen}
              {extra > 0 && ` +${extra}`}
            </Row>
          </div>
        </div>
        <div className={cn("flex flex-col items-center justify-center gap-4 rounded-lg bg-rez-cloud px-4 py-5 text-center md:col-span-2 md:flex-row md:justify-around xl:col-span-1 xl:flex-col", related && "min-[992px]:col-span-1 min-[992px]:flex-col")}>
          {areaRange && <dl>
            <dt className="text-[13px] text-rez-graphite">Area range</dt>
            <dd className="text-base font-semibold">{areaRange}</dd>
          </dl>}
          {saleRange && <dl>
            <dt className="text-[13px] text-rez-graphite">Sale range</dt>
            <dd className="text-base font-semibold">{saleRange}</dd>
            {p.ratePerSqft > 0 && <dd className="text-[11px] text-rez-graphite">(Rs {formatNumber(p.ratePerSqft)}/- psf)</dd>}
          </dl>}
          {rentRange && <dl>
            <dt className="text-[13px] text-rez-graphite">Rent range</dt>
            <dd className="text-base font-semibold">{rentRange}</dd>
            {!!p.rentalYield && <dd className="text-[11px] text-rez-graphite">(Rental Yield: {p.rentalYield}%)</dd>}
          </dl>}
          {/* As on development: no Details without configuration ranges (the title and photo open the project). */}
          {hasRanges && (
            <button
              type="button"
              onClick={toggle}
              aria-expanded={configOpen}
              aria-controls={tableId}
              className="text-[13px] font-semibold tracking-[0.02em] uppercase underline underline-offset-4 hover:text-rez-mocaccino-ink"
            >
              {configOpen ? "Hide Details" : "Details"}
              <span className="sr-only"> of {p.name}&apos;s configurations</span>
            </button>
          )}

        </div>
      </div>
      <ProjectCardFooter project={p} backendBadges related={related} />
    </article>
  );
}
