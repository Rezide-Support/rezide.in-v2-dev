"use client";

export { LiveRealtorSearch as RealtorSearchCard } from "./live-search";

/** Match the live search footprint while URL criteria resolve. */
export function RealtorSearchCardFallback() {
  return <div aria-hidden className="flex w-full flex-col gap-2.5 rounded-[20px] border border-rez-smoke bg-white p-2 sm:min-h-[clamp(54px,3.7vw,64px)] sm:flex-row sm:items-center sm:gap-2 sm:rounded-full sm:p-[clamp(5px,0.35vw,6px)]">
    <div className="h-11 w-full rounded-full bg-rez-cloud sm:w-[220px]" />
    <div className="h-11 w-full flex-1 rounded-full border border-rez-smoke" />
  </div>;
}
