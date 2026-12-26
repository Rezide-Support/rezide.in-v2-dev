"use client";

import Image, { getImageProps } from "next/image";
import { useRef, type ReactNode } from "react";
import { preload } from "react-dom";
import { usePauseOffscreen } from "@/lib/use-pause-offscreen";
import type { CredentialKey } from "./credentials";

const BADGES: { key: CredentialKey; label: string; sub: string }[] = [
  { key: "RERA", label: "RERA registered", sub: "Verified" },
  { key: "GST", label: "GST registered", sub: "Verified" },
  { key: "NAR-India", label: "NAR-India member", sub: "Verified" },
  { key: "Tech", label: "Tech enabled", sub: "On Rezide" },
];

/** Tailwind's `sm` breakpoint (40rem): the desktop banner from here up, the two phone layers below it. */
const DESKTOP = "(width >= 40rem)";
const PHONE = "(width < 40rem)";
/** A 1×1 transparent GIF, shown by a layer on the screen size it isn't for, so nothing is downloaded there. */
const BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/**
 * One banner layer, downloaded only on its own screen size (PERF-34). CSS alone hid the other size's
 * layers but every device still downloaded all three; here the <source> swaps in a blank pixel on the
 * other size, and the head preload carries the same media query.
 */
function HeroLayer({ src, media, className }: { src: string; media: typeof DESKTOP | typeof PHONE; className: string }) {
  preload(src, { as: "image", media, fetchPriority: "high" });
  const { props } = getImageProps({ src, alt: "", fill: true, unoptimized: true, loading: "eager", fetchPriority: "high", className });
  return (
    <picture>
      <source media={media === DESKTOP ? PHONE : DESKTOP} srcSet={BLANK} />
      <img {...props} alt="" />
    </picture>
  );
}

export function RealtorHero({ search }: { search?: ReactNode }) {
  const section = useRef<HTMLElement>(null);
  usePauseOffscreen(section);
  return (
    <section ref={section} className="relative z-10 isolate flex min-h-[min(480px,75svh)] items-center bg-black px-5 py-8 sm:min-h-[520px] sm:px-8 sm:py-16 md:min-h-[calc(100svh-65px)] lg:py-24 short:lg:py-12">
      <div aria-hidden className="absolute inset-0 -z-20 overflow-hidden">
        <HeroLayer src="/images/realtors/hero.webp" media={DESKTOP} className="ken-burns hidden object-cover sm:block" />
        <div className="ken-burns absolute inset-0 overflow-hidden sm:hidden">
          <HeroLayer src="/images/realtors/hero-mobile-base.webp" media={PHONE} className="object-cover object-bottom" />
          <div className="absolute top-[-440px] left-[calc(50%-482px)] h-[1400px] w-[1114px]"><HeroLayer src="/images/realtors/hero-mobile.webp" media={PHONE} className="object-cover object-bottom" /></div>
        </div>
      </div>
      <div aria-hidden className="absolute inset-0 -z-10 bg-black/24 sm:bg-black/55" />
      <div className="mx-auto flex w-full max-w-[860px] flex-col items-center gap-5 md:max-w-[clamp(700px,50vw,860px)] md:gap-[clamp(20px,1.6vw,28px)]">
        <div className="flex flex-col gap-4 text-center">
          <h1 className="text-center text-[36px] leading-[1.1] font-semibold tracking-[-0.02em] text-balance text-white sm:text-[clamp(36px,3.65vw,64px)]">Find your realtor<span className="hidden sm:inline">.</span></h1>
          <p className="hidden text-sm leading-snug tracking-[-0.02em] text-rez-steel sm:block md:text-[clamp(14px,1vw,16px)]">Search verified realtors by name, or by the firm they work with.</p>
        </div>
        {search}
        <ul className="grid w-full grid-cols-[max-content_minmax(0,1fr)] gap-3 p-1 sm:max-w-[560px] sm:grid-cols-2 sm:gap-x-8 sm:gap-y-5 lg:flex lg:max-w-none lg:justify-center lg:gap-8">
          {BADGES.map(badge => (
            <li key={badge.key}>
              <div className="flex items-center gap-3 text-left">
                <Image src="/images/realtors/shield.svg" width={24} height={24} alt="" />
                <span className="flex min-w-0 flex-col gap-0.5"><span className="text-[clamp(11px,3.58vw,14px)] font-semibold text-white sm:text-xs md:text-[15px]">{badge.label}</span><span className="text-xs text-rez-cloud font-secondary sm:text-rez-space">{badge.sub}</span></span>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
