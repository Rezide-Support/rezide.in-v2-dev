"use client";

import Image from "next/image";
import useEmblaCarousel from "embla-carousel-react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { APP_FEATURES } from "./all-features-content";

/** Stacked rows from tablets up; on phones the same features slide sideways. */
export function AllFeatures() {
  const [viewport, carousel] = useEmblaCarousel({ loop: true, breakpoints: { "(min-width: 768px)": { active: false } } });
  const arrow = "absolute top-1/2 z-10 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white shadow-md md:hidden";
  return (
    <section aria-label="Features" className="relative mx-auto w-full max-w-[1240px] px-3 pb-10 md:px-8">
      <div ref={viewport} className="overflow-hidden">
        <ul className="flex items-stretch md:block">
          {APP_FEATURES.map(({ title, points }, index) => (
            <li key={title} className="min-w-0 shrink-0 basis-full px-1 md:mb-10 md:px-0">
              <div className="grid h-full grid-cols-1 content-between items-center gap-8 rounded-[24px] border border-[#eaeaea] bg-[#f2f2f2] p-8 md:grid-cols-2 md:gap-10 md:rounded-[8px] md:p-10">
                <div>
                  <h2 className="mb-6 text-2xl font-semibold uppercase md:mb-10 md:text-4xl"># {index + 1}. {title}</h2>
                  <ul className="list-disc space-y-4 pl-4 text-base text-[#6d6d6d] md:text-lg">
                    {points.map((point) => <li key={point}>{point}</li>)}
                  </ul>
                </div>
                <Image
                  src={`/images/realtor-corner/features/${index + 1}.png`}
                  alt={`${title} in the Rezide app`}
                  width={287}
                  height={580}
                  className={cn("h-[300px] w-full object-contain md:h-auto md:w-[287px]", index % 2 === 0 ? "md:order-first" : "md:justify-self-end")}
                />
              </div>
            </li>
          ))}
        </ul>
      </div>
      <button type="button" aria-label="Previous feature" onClick={() => carousel?.scrollPrev()} className={cn(arrow, "left-1")}><ChevronLeft className="size-5" aria-hidden /></button>
      <button type="button" aria-label="Next feature" onClick={() => carousel?.scrollNext()} className={cn(arrow, "right-1")}><ChevronRight className="size-5" aria-hidden /></button>
    </section>
  );
}
