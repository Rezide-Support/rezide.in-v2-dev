"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { glideScroll } from "@/lib/smooth-scroll";
import { cn } from "@/lib/utils";

/**
 * Horizontal carousel (v1 Similar / Nearby rails). Native scroll-snap so touch
 * and trackpads work; arrow buttons page by one viewport; the track is
 * focusable so arrow keys scroll it. Respects reduced motion.
 */
export function Rail({ label, children, itemClassName, mobileStack = false, showMobileCounter = false, showMobileArrows = false, className }: { label: string; children: ReactNode; itemClassName?: string; mobileStack?: boolean; showMobileCounter?: boolean; showMobileArrows?: boolean; className?: string }) {
  const track = useRef<HTMLUListElement>(null);
  const [activeSlide, setActiveSlide] = useState(1);
  const [edges, setEdges] = useState({ start: true, end: showMobileArrows });

  const update = useCallback(() => {
    const el = track.current;
    if (!el) return;
    if (showMobileCounter) {
      const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
      const stride = el.clientWidth + gap;
      if (stride > 0) setActiveSlide(Math.round(el.scrollLeft / stride) + 1);
    }
    const start = el.scrollLeft <= 4;
    const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
    // Runs on every scroll event: keep the same state while the arrows don't change, so React
    // doesn't re-render the rail and every card in it on each one (performance audit PERF-49).
    setEdges((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
  }, [showMobileCounter]);

  useEffect(() => {
    update();
    const el = track.current;
    if (!el) return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [update]);

  const stop = useRef<() => void>(() => {});
  useEffect(() => () => stop.current(), []);

  /**
   * Glides a page of cards, landing on a card's edge: Next brings the first card that isn't
   * fully shown to the start; Previous goes back to the first card from which every card
   * before the current one fits in a viewport (the gap after the last of them is off-screen).
   */
  const page = (dir: 1 | -1) => {
    const el = track.current;
    if (!el) return;
    const starts = Array.from(el.children, (c) => (c as HTMLElement).offsetLeft);
    const at = el.scrollLeft;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    const left =
      dir === 1
        ? (Array.from(el.children as HTMLCollectionOf<HTMLElement>).find((c) => c.offsetLeft + c.offsetWidth > at + el.clientWidth + 1)?.offsetLeft ?? at + el.clientWidth)
        : (starts.find((s) => s >= at - el.clientWidth - gap - 1) ?? 0);
    stop.current();
    stop.current = glideScroll(el, left);
  };

  const items = Children.toArray(children);
  const arrow = cn(
    "absolute top-1/2 z-10 size-9 -translate-y-1/2 items-center justify-center rounded-full border border-rez-smoke bg-white shadow-rez-sm transition-opacity hover:border-black disabled:pointer-events-none disabled:opacity-0 focus-visible:ring-[3px] focus-visible:ring-rez-mocaccino/60 focus-visible:outline-none",
    showMobileArrows ? "flex" : "hidden sm:flex",
  );

  return (
    <div className={cn("relative", className)}>
      <button type="button" className={cn(arrow, showMobileArrows ? "-left-2" : "-left-4 min-[1400px]:-left-12")} onClick={() => page(-1)} disabled={edges.start} aria-label={`Previous: ${label}`}>
        <ArrowLeft className="size-4" aria-hidden />
      </button>
      <ul
        ref={track}
        onScroll={update}
        tabIndex={0}
        aria-label={label}
        className={cn("relative flex snap-x snap-mandatory gap-4 scroll-smooth pb-2 scrollbar-none focus-visible:ring-[3px] focus-visible:ring-rez-mocaccino/45 focus-visible:outline-none motion-reduce:scroll-auto", mobileStack ? "flex-col sm:flex-row sm:overflow-x-auto" : "overflow-x-auto")}
      >
        {items.map((child, i) => (
          <li key={i} className={cn("relative w-full shrink-0 snap-start", itemClassName)}>
            {child}
          </li>
        ))}
      </ul>
      {showMobileCounter && items.length > 1 && (
        <p className="text-center text-xs text-rez-graphite min-[431px]:hidden">{activeSlide} / {items.length}</p>
      )}
      <button type="button" className={cn(arrow, showMobileArrows ? "-right-2" : "-right-4 min-[1400px]:-right-12")} onClick={() => page(1)} disabled={edges.end} aria-label={`Next: ${label}`}>
        <ArrowRight className="size-4" aria-hidden />
      </button>
    </div>
  );
}
