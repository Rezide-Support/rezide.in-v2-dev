"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { DashList } from "./detail-ui";

/** Size the scroll area to seven complete features, including wrapped text. */
export function KeyFeaturesList({ items }: { items: string[] }) {
  const container = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number>();
  useEffect(() => {
    const list = container.current?.querySelector("ul");
    if (!list) return;
    const measure = () => {
      const rows = list.children;
      if (rows.length <= 7) { setHeight(undefined); return; }
      const first = rows[0].getBoundingClientRect();
      const seventh = rows[6].getBoundingClientRect();
      const scale = list.getBoundingClientRect().width / list.offsetWidth || 1;
      setHeight((seventh.bottom - first.top) / scale);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, [items]);
  const style = height === undefined ? undefined : { "--key-features-height": `${height}px` } as CSSProperties;
  return <div ref={container} tabIndex={0} role="region" aria-label="Key features" style={style} className="min-h-0 pr-2 outline-none lg:max-h-[var(--key-features-height,none)] lg:overflow-y-auto lg:overscroll-contain [scrollbar-width:thin] [scrollbar-color:transparent_transparent] group-hover/key-features:[scrollbar-color:#dfe1e3_transparent] focus-visible:[scrollbar-color:#dfe1e3_transparent] focus-visible:ring-2 focus-visible:ring-rez-mocaccino [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-transparent group-hover/key-features:[&::-webkit-scrollbar-thumb]:bg-[#dfe1e3]">
    <DashList items={items} className="lg:gap-2.5 lg:[&_li]:text-[13px] lg:[&_li]:leading-5 lg:[&_li]:text-[#444]" />
  </div>;
}
