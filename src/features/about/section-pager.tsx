"use client";

import { Children, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Keyboard, Mousewheel } from "swiper/modules";
import { Swiper, SwiperSlide, useSwiper } from "swiper/react";
import type { Swiper as SwiperInstance } from "swiper";
import "swiper/css";

// Short screens need native scrolling until the reader reaches a section boundary.
function SlideContent({ children }: { children: ReactNode }) {
  const swiper = useSwiper();
  const ref = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number; top: boolean; bottom: boolean } | null>(null);
  useEffect(() => {
    const el = ref.current!;
    const measure = () => {
      const tall = el.scrollHeight > el.clientHeight + 1;
      el.classList.toggle("swiper-no-swiping", tall);
      el.style.overflowY = tall ? "auto" : "visible";
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(el.firstElementChild!);
    measure();
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || (e.deltaY > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0)) {
        e.stopPropagation();
      }
    };
    el.addEventListener("wheel", wheel, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener("wheel", wheel);
    };
  }, []);
  return (
    <div
      ref={ref}
      className="scrollbar-none h-full overscroll-contain"
      onTouchStart={({ currentTarget: el, touches }) => {
        start.current = null;
        if (touches.length !== 1 || !el.classList.contains("swiper-no-swiping")) return;
        start.current = { x: touches[0].clientX, y: touches[0].clientY, top: el.scrollTop <= 0, bottom: el.scrollTop + el.clientHeight >= el.scrollHeight - 1 };
      }}
      onTouchEnd={({ changedTouches }) => {
        const from = start.current;
        start.current = null;
        if (!from) return;
        const dy = from.y - changedTouches[0].clientY;
        if (Math.abs(dy) <= Math.max(40, Math.abs(from.x - changedTouches[0].clientX))) return;
        if (dy > 0 && from.bottom) swiper.slideNext();
        if (dy < 0 && from.top) swiper.slidePrev();
      }}
    >
      {children}
    </div>
  );
}

const subscribe = () => () => {};

export function SectionPager({ labels, children }: { labels: string[]; children: ReactNode }) {
  const slider = useRef<SwiperInstance | null>(null);
  const [active, setActive] = useState(0);
  // Swiper's Mousewheel module reads Date.now() during construction.
  // Keep the sections readable until the browser hydrates the slider.
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  if (!hydrated) return <div className="h-dvh overflow-y-auto">{children}</div>;
  return (
    <>
      <Swiper
        className="h-dvh w-full"
        direction="vertical"
        modules={[Mousewheel, Keyboard]}
        mousewheel={{ forceToAxis: true }}
        keyboard={{ enabled: true }}
        onSwiper={(instance) => {
          slider.current = instance;
          if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) instance.params.speed = 0;
        }}
        onSlideChange={(instance) => setActive(instance.activeIndex)}
      >
        {Children.map(children, (child, i) => (
          <SwiperSlide key={labels[i]} inert={active !== i}>
            <SlideContent>{child}</SlideContent>
          </SwiperSlide>
        ))}
      </Swiper>
      <nav aria-label="Page sections" className="fixed top-1/2 right-2 z-30 hidden -translate-y-1/2 flex-col gap-1.5 min-[992px]:flex">
        {labels.map((label, i) => (
          <button key={label} type="button" aria-label={`Go to ${label}`} aria-current={active === i || undefined}
            onClick={() => slider.current?.slideTo(i)}
            className="size-2 rounded-full bg-black opacity-20 hover:opacity-60 aria-[current=true]:opacity-100" />
        ))}
      </nav>
    </>
  );
}
