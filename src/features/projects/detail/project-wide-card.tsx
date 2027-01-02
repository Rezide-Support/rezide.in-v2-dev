"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Building2, ChevronDown, ChevronUp, House, LayoutGrid } from "lucide-react";
import { ConfigurationTable, MobileStatusLine, PROJECT_CARD_METRICS, PROJECT_CARD_PHOTO, ProjectCardFooter, ProjectLogoBadge, ProjectPhotoRanges } from "@/features/projects/project-card";
import { ConfigurationRangeSheet } from "@/features/projects/configuration-range-sheet";
import { ProjectMediaButtons } from "@/features/projects/project-media";
import { ShareButton } from "@/features/properties/share-button";
import { ShareProjectButton } from "../share-project";
import { Viewer } from "@/features/properties/detail/media-gallery";
import { formatAreaRange, formatPriceRange } from "@/features/properties/detail/format";
import { SaveIconButton } from "@/features/properties/detail/save-actions";
import { formatAreaNumber, formatProjectPsf } from "@/lib/format";
import { projectPath } from "@/lib/project-url";
import { cn } from "@/lib/utils";
import type { Project } from "@/types/models";

function Row({ icon: IconCmp, label, children }: { icon: typeof Building2; label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-4 border-b border-rez-smoke py-3 max-[992px]:py-0 min-[992px]:last:border-b-0">
      <span aria-hidden className="hidden size-10 shrink-0 min-[992px]:flex items-center justify-center rounded-full bg-rez-cloud">
        <IconCmp className="size-5" strokeWidth={1.5} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm text-rez-graphite">{label}</div>
        <div className="text-sm max-[992px]:mt-2 max-[992px]:pb-1 max-[992px]:font-semibold min-[992px]:text-[15px]">{children}</div>
      </div>
    </div>
  );
}

/** Wide project card for account activity and the Similar / Nearby rails. */
export function ProjectWideCard({ project: p, similar = false, useProjectSharePopup = false }: { project: Project; similar?: boolean; useProjectSharePopup?: boolean }) {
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
    : similar ? "NA" : null;
  const saleRange = !similar && p.saleRangeLabel ? currencyLabel(p.saleRangeLabel)
    : saleMin > 0 && saleMax > 0 ? formatPriceRange(saleMin, saleMax) : null;
  const rentRangeLabel = p.rentRangeLabel ? currencyLabel(p.rentRangeLabel) : null;
  const numericRentRange = (rentMin ?? 0) > 0 && (rentMax ?? 0) > 0 ? formatPriceRange(rentMin, rentMax) : null;
  const rentRange = similar ? numericRentRange ?? rentRangeLabel : rentRangeLabel ?? numericRentRange;
  const href = projectPath(p);
  const projectSize = `${p.acres} ${p.acres === 1 ? "Acre" : "Acres"} · ${p.towers} ${p.towers === 1 ? "Tower" : "Towers"} · ${p.units} ${p.units === 1 ? "Unit" : "Units"}`;
  const toggle = () => setConfigOpen((o) => !o);
  return (
    <article className="relative flex h-full flex-col overflow-hidden rounded-xl border border-rez-smoke bg-white">
      <div className="grid flex-1 grid-cols-1 min-[992px]:grid-cols-12 min-[992px]:gap-6 min-[992px]:p-4">
        <div className="flex min-w-0 flex-col min-[992px]:col-span-3 min-[992px]:gap-2">
          <div className={cn(PROJECT_CARD_PHOTO, p.videoUrl || p.vrTourUrl ? "min-[992px]:h-[200px]" : "min-[992px]:h-[300px]")}>
            <Viewer key={p.id} images={p.images.slice(0, 5)} label={p.name} cardHref={href} cardTarget="_blank" dots />
            <ProjectPhotoRanges project={p} sale={saleRange} rent={rentRange} />
            <ProjectLogoBadge project={p} />
          </div>
          <ProjectMediaButtons project={p} className="max-[992px]:px-2 max-[992px]:pt-2" />
        </div>
        <div className="flex min-w-0 flex-col max-[992px]:px-4 max-[992px]:py-4 min-[992px]:col-span-7">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-lg leading-tight font-semibold min-[992px]:text-xl">
                <Link href={projectPath(p)} target="_blank" rel="noopener noreferrer" className="hover:underline">
                  {p.name}
                </Link>
              </h3>
              <p className="text-xs font-medium text-rez-graphite min-[992px]:text-sm">
                {p.developer} · {p.locality}, {p.city}
              </p>
              <MobileStatusLine project={p} />
            </div>
            <div className="z-20 flex shrink-0 gap-1 [&_button]:size-9 max-[992px]:absolute max-[992px]:top-2 max-[992px]:right-2 max-[992px]:gap-3 max-[992px]:[&_button]:size-6 max-[992px]:[&_button]:bg-white max-[992px]:[&_button]:p-0 max-[992px]:[&_svg]:size-3.5">
              <SaveIconButton list="shortlist" kind="project" id={p.id} title={p.name} />
              <SaveIconButton list="compare" kind="project" id={p.id} title={p.name} />
              {useProjectSharePopup
                ? <ShareProjectButton project={p} className="size-9 border-transparent text-[#747480] hover:text-black min-[993px]:[&_svg]:size-[18px]" />
                : <ShareButton iconOnly title={p.name} path={href} className="size-9 border-transparent" />}
            </div>
          </div>
          <div className="mt-2 max-[992px]:mt-4 max-[992px]:space-y-4">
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
                      className="-m-1 rounded p-1 text-black max-[992px]:hidden hover:bg-black/[0.06] focus-visible:ring-2 focus-visible:ring-black focus-visible:outline-none"
                    >
                      {configOpen ? <ChevronUp className="size-4" aria-hidden /> : <ChevronDown className="size-4" aria-hidden />}
                    </button>
                  )}
                </span>
              }
            >
              <div className="min-[992px]:hidden flex items-center justify-between gap-2">
                <span>{[p.configurations, areaRange === "NA" ? null : areaRange].filter(Boolean).join(" · ")}</span>
                {(hasRanges || (areaRange && areaRange !== "NA")) && <ConfigurationRangeSheet projectName={p.name} rows={ranges} />}
              </div>
              <div className="max-[992px]:hidden">
                {configOpen && hasRanges ? <ConfigurationTable id={tableId} rows={ranges} /> : p.configurations}
              </div>
            </Row>
            <div className="max-[992px]:hidden">
              <Row icon={House} label="Amenities">
                {amen}
                {extra > 0 && ` +${extra}`}
              </Row>
            </div>
          </div>
        </div>
        <div className={PROJECT_CARD_METRICS}>
          {areaRange && <dl>
            <dt className="text-sm font-semibold text-rez-graphite">Area range</dt>
            <dd className="text-lg font-semibold">{areaRange}</dd>
          </dl>}
          {saleRange && <dl>
            <dt className="text-sm font-semibold text-rez-graphite">Sale range</dt>
            <dd className="text-lg font-semibold">{saleRange}</dd>
            {p.ratePerSqft > 0 && <dd className="text-xs text-rez-graphite">{formatProjectPsf(p.ratePerSqft)}</dd>}
          </dl>}
          {rentRange && <dl>
            <dt className="text-sm font-semibold text-rez-graphite">Rent range</dt>
            <dd className="text-lg font-semibold">{rentRange}</dd>
            {!!p.rentalYield && <dd className="text-xs text-rez-graphite">(Rental Yield: {p.rentalYield}%)</dd>}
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
      <ProjectCardFooter project={p} backendBadges />
    </article>
  );
}
