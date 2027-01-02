"use client";

import { Check, ChevronDown, Minus } from "lucide-react";
import { useId, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import { COMPARE_SECTIONS, PLANS, PLAN_ORDER, type CompareSection, type CompareValue } from "./pricing-content";
import { BillingSwitch, Either, PlanLink, type Billing } from "./pricing-parts";

/** Sections open at first on phones; wider screens open all. */
const OPEN_ON_PHONES = 2;
const WIDE = "(min-width: 64rem)"; // Tailwind's lg

function useWide() {
  return useSyncExternalStore(
    (changed) => {
      const query = window.matchMedia?.(WIDE);
      query?.addEventListener("change", changed);
      return () => query?.removeEventListener("change", changed);
    },
    () => window.matchMedia?.(WIDE).matches ?? true,
    () => true,
  );
}

function Value({ value }: { value: CompareValue }) {
  if (typeof value === "string") return value;
  const Mark = value ? Check : Minus;
  return (
    <>
      <Mark className={cn("size-[22px]", value ? "text-[#111318]" : "text-[#7A808C]")} strokeWidth={2} aria-hidden />
      <span className="sr-only">{value ? "Included" : "Not included"}</span>
    </>
  );
}

/*
 * Each section is one table. On phones its rows become a feature name above three columns: the roles are written out
 * because browsers stop treating a table as one once its `display` changes.
 */
function Section({ section, index }: { section: CompareSection; index: number }) {
  const id = useId();
  const wide = useWide();
  // Until it's pressed, CSS decides (below), so the page doesn't move once it is interactive.
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = chosen ?? (wide || index < OPEN_ON_PHONES);
  const closedAtFirst = chosen === null && index >= OPEN_ON_PHONES;
  return (
    <div className="border-t border-[#E1E3E8] first:border-t-0 lg:border-t-0">
      <h3>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setChosen(!open)} className="flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-4 py-3.5 text-left text-lg leading-[1.3] font-semibold lg:pt-[26px] lg:text-xl">
          {section.title}
          <ChevronDown className={cn("size-[22px] shrink-0 transition-transform motion-reduce:transition-none", closedAtFirst ? "lg:rotate-180" : open && "rotate-180")} strokeWidth={1.7} aria-hidden />
        </button>
      </h3>
      <div id={id} className={closedAtFirst ? "hidden lg:block" : open ? "block" : "hidden"}>
        <table role="table" aria-label={section.title} className="block w-full table-fixed border-separate border-spacing-0 lg:table">
          <thead role="rowgroup" className="sr-only lg:not-sr-only lg:table-header-group">
            <tr role="row">
              <th role="columnheader" scope="col" className="p-0 text-[0px] leading-none lg:w-[31%]"><span className="sr-only">Feature</span></th>
              {PLAN_ORDER.map((plan) => <th key={plan} role="columnheader" scope="col" className="p-0 text-[0px] leading-none lg:w-[23%]"><span className="sr-only">{PLANS[plan].name}</span></th>)}
            </tr>
          </thead>
          <tbody role="rowgroup" className="block lg:table-row-group">
            {section.rows.map((row) => (
              <tr key={row.feature} role="row" className="grid grid-cols-3 border-t border-[#E1E3E8] pt-3.5 lg:table-row lg:border-t-0 lg:pt-0">
                <th role="rowheader" scope="row" className="col-span-3 text-left text-sm leading-5 font-semibold lg:border-t lg:border-[#E1E3E8] lg:py-4 lg:pr-5 lg:align-top lg:text-[15px] lg:leading-6 lg:font-medium">{row.feature}</th>
                {PLAN_ORDER.map((plan) => (
                  <td
                    key={plan}
                    role="cell"
                    className={cn(
                      "min-w-0 pt-2 pr-2 pb-3.5 text-sm leading-5 break-words lg:border-t lg:border-[#E1E3E8] lg:px-5 lg:py-4 lg:align-top lg:text-[15px] lg:leading-6 lg:text-[#111318]",
                      plan === "free" ? "text-[#545A66]" : "pl-3",
                      plan === "classic" ? "bg-[#F4F3F1] font-semibold text-[#111318]" : "text-[#545A66]",
                    )}
                  >
                    <Value value={row[plan]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Plan names, prices and buttons, kept in view under the site's header while the table scrolls. */
function PlanBar({ billing }: { billing: Billing }) {
  const { prices, yearly } = billing;
  return (
    <div className="sticky top-16 z-10 grid grid-cols-3 border-b border-[#E1E3E8] bg-white lg:grid-cols-[31%_23%_23%_23%] [@media(max-height:480px)]:static">
      <div className="hidden items-end py-5 pr-3 lg:flex">
        <BillingSwitch billing={billing} className="bg-[#F4F3F1]" />
      </div>
      {PLAN_ORDER.map((plan) => {
        const classic = plan === "classic";
        return (
          <div key={plan} className={cn("flex min-w-0 flex-col justify-between gap-3.5 py-3 pr-2 lg:p-5", plan !== "free" && "pl-3", classic && "rounded-t-[14px] bg-[#111318] text-white lg:rounded-t-[18px]")}>
            <div>
              <p className="text-sm leading-5 font-semibold lg:text-base lg:leading-6">{PLANS[plan].name}</p>
              <p className={cn("font-semibold whitespace-nowrap lg:text-[22px]/[30px] lg:tracking-[-0.4px]", plan === "custom" ? "text-sm/6" : "text-[17px]/6")}>
                {classic ? (
                  <span className="flex flex-wrap items-baseline gap-x-1.5">
                    <Either second={yearly} a={prices.monthly} b={prices.yearly} />
                    <span className="sr-only text-[13px] leading-5 font-medium tracking-normal lg:not-sr-only">per user/month</span>
                  </span>
                ) : PLANS[plan].price}
              </p>
            </div>
            <PlanLink plan={plan} yearly={yearly} className={cn("hidden min-h-11 border-[1.5px] bg-white px-2 text-sm text-[#111318] lg:flex", classic ? "border-white hover:bg-white/90" : "border-[#111318] hover:bg-black/5")} />
          </div>
        );
      })}
    </div>
  );
}

export function PricingCompare({ billing }: { billing: Billing }) {
  return (
    <section id="compare" aria-labelledby="compare-title" className="mx-auto w-full max-w-[1344px] scroll-mt-16 px-4 py-12 md:px-8 lg:py-20">
      <h2 id="compare-title" className="text-[30px] leading-[1.1] font-semibold tracking-[-1px] lg:text-[40px]">Compare plans</h2>
      <BillingSwitch billing={billing} className="mt-5 bg-[#F4F3F1] sm:w-fit lg:hidden" />
      <div className="mt-5 lg:mt-7">
        <PlanBar billing={billing} />
        <div>{COMPARE_SECTIONS.map((section, i) => <Section key={section.title} section={section} index={i} />)}</div>
      </div>
    </section>
  );
}
