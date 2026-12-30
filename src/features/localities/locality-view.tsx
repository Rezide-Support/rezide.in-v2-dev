"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { propertySearchHref } from "@/features/search/criteria";
import { cn } from "@/lib/utils";
import type { LocalityDetail } from "@/services/localities";

/*
 * rezide.in's locality page (/locality/{id}), opened from a project's "Explore {locality}"
 * photo: a sliding banner with the "Welcome to …" card, KEY DETAILS (four numbered notes,
 * each with "Read More"), links to the locality's properties for rent and sale, and its map.
 */

/** Section headings, as the project page's (SectionHeading): 28px, 32px on large screens; phones keep 16px. */
const HEADING = "mb-5 text-center text-base leading-tight font-semibold tracking-[-0.01em] text-black uppercase md:text-[28px] lg:text-[32px]";

/** rezide.in shows the first 200 characters of each note, the rest under "Read More". */
const PREVIEW = 200;
/** rezide.in's banner moves on every 2 seconds, pausing while the pointer is over it. */
const AUTOPLAY_MS = 2000;

/** rezide.in's banner: the locality's photos sliding by (a plain grey band when it has none). */
function Banner({ images: photos, name, className }: { images: string[]; name: string; className?: string }) {
  // No photos: rezide.in's animated "empty" picture (its /assets/image/empty.gif), filling the banner.
  const images = photos.length ? photos : ["/images/locality-empty.gif"];
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = images.length;
  useEffect(() => {
    if (n < 2 || paused) return;
    const t = window.setInterval(() => setIndex((i) => (i + 1) % n), AUTOPLAY_MS);
    return () => window.clearInterval(t);
  }, [n, paused]);
  const go = (i: number) => setIndex(((i % n) + n) % n);
  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={`Photos of ${name}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={cn("relative overflow-hidden bg-rez-cloud", className)}
    >
      <div className="flex h-full transition-transform duration-700 ease-in-out" style={{ transform: `translateX(${-index * 100}%)` }}>
        {images.map((src, i) => (
          <div key={`${src}:${i}`} className="relative h-full w-full shrink-0" aria-hidden={i !== index}>
            <Image src={src} alt={`${name}, photo ${i + 1} of ${n}`} fill sizes="100vw" priority={i === 0} className="object-cover" />
          </div>
        ))}
      </div>
      {n > 1 && (
        <>
          <button
            type="button"
            onClick={() => go(index - 1)}
            aria-label="Previous photo"
            className="absolute top-1/2 left-6 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full border bg-white text-black md:flex"
          >
            <ArrowLeft className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => go(index + 1)}
            aria-label="Next photo"
            className="absolute top-1/2 right-6 hidden size-8 -translate-y-1/2 items-center justify-center rounded-full border bg-white text-black md:flex"
          >
            <ArrowRight className="size-4" aria-hidden />
          </button>
        </>
      )}
    </div>
  );
}

/** rezide.in's "Read More": the whole note in a dialog (a sheet from the bottom on phones). */
function ReadMore({ title, text }: { title: string; text: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-9 rounded-md border-black px-4 text-xs font-medium md:text-[13px]">
          Read More<span className="sr-only">: {title.toLowerCase()}</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[600px] overflow-y-auto sm:max-w-[750px] max-md:top-auto max-md:bottom-0 max-md:max-w-full max-md:translate-y-0 max-md:rounded-b-none">
        <DialogHeader className="border-b border-rez-smoke pb-3 sm:text-center md:pb-4">
          <DialogTitle className="sm:text-center">{title}</DialogTitle>
          <DialogDescription className="sr-only">The full note about this locality.</DialogDescription>
        </DialogHeader>
        <p className="mb-3 text-sm leading-relaxed whitespace-pre-line text-rez-graphite sm:text-[15px]">{text}</p>
      </DialogContent>
    </Dialog>
  );
}

/** "Welcome to Lower Parel." and its description (rezide.in adds the full stops). */
function Welcome({ l, className, titleClass, textClass }: { l: LocalityDetail; className?: string; titleClass?: string; textClass?: string }) {
  return (
    <div className={className}>
      <h1 className={cn("leading-tight font-semibold tracking-[-0.01em] text-black", titleClass)}>{`Welcome to ${l.name}.`}</h1>
      {l.description && <p className={cn("font-normal whitespace-pre-line text-rez-graphite", textClass)}>{`${l.description.replace(/\.$/, "")}.`}</p>}
    </div>
  );
}

export function LocalityView({ locality: l }: { locality: LocalityDetail }) {
  const notes = [
    { title: "WHAT TO EXPECT", text: l.whatToExpect },
    { title: "THE LIFESTYLE", text: l.lifestyle },
    { title: "UNEXPECTED APPEAL", text: l.unexpectedAppeal },
    { title: "THE MARKET", text: l.market },
  ];
  const mapQuery = [l.name, l.city].filter(Boolean).join(", ");

  return (
    // As the project and realtor pages: on tablets and laptops the whole page is drawn a little smaller, so it
    // fits the screen like on a big monitor (full size from 1600px; phones unchanged). Popups open outside it.
    // --page-zoom lets the banner still fill the screen exactly despite the zoom.
    <div className="flex flex-col md:max-lg:[zoom:0.9] md:max-lg:[--page-zoom:0.9] lg:max-[1439.98px]:[zoom:0.85] lg:max-[1439.98px]:[--page-zoom:0.85] min-[1440px]:max-[1599.98px]:[zoom:0.92] min-[1440px]:max-[1599.98px]:[--page-zoom:0.92]">
      {/* Desktop: the banner with the welcome card on its right. */}
      <div className="hidden md:grid">
        {/* Fills one screen below the 65px header (64px + 1px border), as the projects hero does, so the
            photo and the welcome card are seen whole without scrolling. Never shorter than the card needs. */}
        <Banner images={l.images} name={l.name} className="col-start-1 row-start-1 h-[calc((100svh-65px)/var(--page-zoom,1))] min-h-[460px] w-full" />
        {/* Above the banner (which is positioned, so it would otherwise paint over this). */}
        <div className="pointer-events-none relative z-10 col-start-1 row-start-1 mr-[11%] flex items-center justify-end">
          <div
            tabIndex={0}
            role="region"
            aria-label={`About ${l.name}`}
            className="pointer-events-auto max-h-[284px] w-[min(100%,446px)] overflow-y-auto pr-4 [zoom:calc(1/var(--page-zoom,1))] [scrollbar-color:transparent_transparent] [scrollbar-gutter:stable] [scrollbar-width:thin] hover:[scrollbar-color:white_transparent] focus-visible:[scrollbar-color:white_transparent]"
          >
            <Welcome
              l={l}
              className="bg-white p-4 pt-5"
              titleClass="text-[28px] leading-[1.1] lg:text-4xl lg:leading-10"
              textClass="mt-5 text-sm leading-5"
            />
          </div>
        </div>
      </div>
      {/* Phones: the banner, then the welcome card over a beige band. */}
      <div className="md:hidden">
        <Banner images={l.images} name={l.name} className="h-[300px] w-full" />
        <div className="bg-rez-cream px-3 pb-6">
          <Welcome
            l={l}
            className="relative -mt-16 w-full rounded-xl border border-rez-smoke bg-white p-10"
            titleClass="py-5 text-xl"
            textClass="text-xs"
          />
        </div>
      </div>

      <section aria-labelledby="key-details" className="mx-auto w-full max-w-[1280px] px-4 pt-10 md:px-8">
        <h2 id="key-details" className={HEADING}>
          KEY DETAILS
        </h2>
        <hr className="border-rez-smoke md:hidden" />
        <ol className="mt-5 grid grid-cols-1 gap-8 md:grid-cols-2 lg:mt-10">
          {notes.map((n, i) => (
            // Baseline-aligned, so each number sits on the same line as its title.
            <li key={n.title} className="flex items-baseline gap-4">
              <span aria-hidden className="w-5 shrink-0 text-xl leading-tight font-bold text-rez-mocaccino-ink md:text-2xl">
                {i + 1}
              </span>
              <div>
                {/* The project page's card titles (KEY FEATURES, VISIT DETAILS). */}
                <h3 className="text-base leading-tight font-semibold tracking-[0.02em] text-black md:text-[17px]">{n.title}</h3>
                <p className="my-3 text-xs font-normal whitespace-pre-line text-rez-graphite md:text-sm md:leading-relaxed lg:text-[15px]">{n.text.substring(0, PREVIEW)}</p>
                {n.text && <ReadMore title={n.title} text={n.text} />}
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-10 grid grid-cols-2 gap-2 px-2 md:gap-4">
          <Button variant="outline" asChild className="h-auto min-h-9 w-full py-2 text-center text-xs whitespace-normal md:text-sm">
            <Link href={propertySearchHref({ ...(l.city ? { city: l.city } : {}), intent: "rent", localities: [l.name] })} target="_blank" rel="noopener">
              {`Properties for rent in ${l.name}`}
            </Link>
          </Button>
          <Button asChild className="h-auto min-h-9 w-full py-2 text-center text-xs whitespace-normal md:text-sm">
            <Link href={propertySearchHref({ ...(l.city ? { city: l.city } : {}), intent: "buy", localities: [l.name] })} target="_blank" rel="noopener">
              {`Properties for sale in ${l.name}`}
            </Link>
          </Button>
        </div>
      </section>

      <section aria-labelledby="located-in" className="mx-auto w-full max-w-[1280px] px-4 py-10 md:px-8">
        <h2 id="located-in" className={HEADING}>
          {`Located in ${l.name}`}
        </h2>
        <iframe
          title={`Map of ${l.name}`}
          src={`https://www.google.com/maps?q=${encodeURIComponent(mapQuery)}&output=embed`}
          className="h-[400px] w-full rounded-xl border-0"
          loading="lazy"
          allowFullScreen
          referrerPolicy="no-referrer-when-downgrade"
        />
      </section>
    </div>
  );
}
