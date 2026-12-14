"use client";

import { Info } from "lucide-react";
import { useState, type ReactElement } from "react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { ProjectConfiguration } from "@/types/models";
import { rsInr, shortInr, V1Toggle } from "./detail/v1-ui";

/*
 * rezide.in's "Price and Area Range" (project card, phones): the ⓘ beside the configurations opens
 * a bottom sheet with a Sale Range / Rent Range switch and, per configuration, its area range and
 * that range with the rate per sq ft.
 */

type Kind = "sale" | "rent";

const KINDS: { value: Kind; label: string }[] = [
  { value: "sale", label: "Sale Range" },
  { value: "rent", label: "Rent Range" },
];

/** "Rs 56.25 Cr. - 80.66 Cr.", or "-" without both ends. */
const rangeText = (min?: number, max?: number) => (min && max ? `Rs ${shortInr(min)} - ${shortInr(max)}` : "-");

/** "Rs 1,96,000/- psf" (rezide.in's three significant digits), or "-" without a rate. */
const psfText = (psf?: number) => (psf ? `${rsInr(psf)}/- psf` : "-");

export function ConfigurationRangeSheet({ projectName, rows, initialKind = "sale", trigger }: { projectName: string; rows: ProjectConfiguration[]; initialKind?: Kind; trigger?: ReactElement }) {
  const [kind, setKind] = useState<Kind>(initialKind);
  const sale = kind === "sale";
  return (
    <Sheet onOpenChange={(open) => open && setKind(initialKind)}>
      {trigger ? <SheetTrigger asChild>{trigger}</SheetTrigger> : <SheetTrigger
        aria-label={`Price and area range of ${projectName}`}
        // Above the card's stretched link, so a tap opens the sheet rather than the project.
        className="relative z-10 -m-1 shrink-0 rounded-full p-1 text-black hover:bg-black/[0.06] focus-visible:ring-2 focus-visible:ring-black focus-visible:outline-none"
      >
        <Info className="size-4" aria-hidden />
      </SheetTrigger>}
      <SheetContent side="bottom" className="max-h-[85dvh] gap-0 overflow-y-auto rounded-t-2xl p-4 pb-6">
        <span aria-hidden className="mx-auto mb-3 h-1.5 w-16 rounded-full bg-gray-200" />
        <SheetHeader className="p-0 pb-4">
          <SheetTitle className="text-lg font-semibold">Price and Area Range</SheetTitle>
          <SheetDescription className="sr-only">Area, sale and rent ranges of each configuration in {projectName}</SheetDescription>
        </SheetHeader>
        <V1Toggle label="Range type" value={kind} onChange={setKind} options={KINDS} className="mb-5 h-12 w-full self-stretch rounded-2xl border-0 p-1.5 shadow-[0_2px_10px_rgba(0,0,0,0.12)] [&>button]:rounded-xl [&>button]:text-base" />
        <table className="w-full border-collapse border border-[#F3F0F0] text-center">
          <thead>
            <tr className="bg-[#FAFAF9] text-sm text-[#242424]">
              <th scope="col" className="h-11 px-2 font-medium">Configuration</th>
              <th scope="col" className="h-11 px-2 font-medium">{sale ? "Sale Range" : "Rent Range"}</th>
            </tr>
          </thead>
          <tbody>
            {!rows.length && <tr><td colSpan={2} className="p-4 text-sm text-rez-graphite">No data available</td></tr>}
            {rows.map((r) => (
              <tr key={r.bhk} className="border-t border-[#F3F0F0]">
                <td className="px-2 py-2.5">
                  <p className="text-sm font-semibold text-black">{r.bhk}</p>
                  <p className="text-xs text-rez-graphite">{r.areaMin && r.areaMax ? `${r.areaMin} - ${r.areaMax}sq.ft` : "-"}</p>
                </td>
                <td className="px-2 py-2.5 text-sm text-[#242424]">
                  <p>{sale ? rangeText(r.saleMin, r.saleMax) : rangeText(r.rentMin, r.rentMax)}</p>
                  {/* rezide.in's rent side shows a yield line instead of the rate; the backend has no per-configuration yield, so it reads "- -". */}
                  <p className="text-xs text-rez-graphite">{sale ? psfText(r.salePsf) : "Yield - -"}</p>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </SheetContent>
    </Sheet>
  );
}
