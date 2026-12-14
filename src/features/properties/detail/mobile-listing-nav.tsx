"use client";

import { useEffect, useRef, useState } from "react";
import { useSession } from "@/stores/session";
import { cn } from "@/lib/utils";

const SECTIONS = [
  ["overview", "Overview"], ["key", "Key features"], ["visit", "Visit details"],
  ["brokers", "Listing broker"], ["property", "Property"], ["dimensions", "Dimensions"],
  ["amenities", "Amenities"], ["project", "Project"], ["neighborhood", "Locality"],
  ["recent", "Transactions"], ["similar", "Similar apartments"], ["compare", "Compare apartments"],
] as const;

/** Listing-only navigation; dialogs use z-50 and stay above this z-40 bar. */
export function MobileListingNav() {
  const { status } = useSession();
  const [visible, setVisible] = useState<string[]>([]);
  const [active, setActive] = useState("overview");
  const strip = useRef<HTMLElement>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const sections = SECTIONS.filter(([id]) => {
        if ((id === "recent" || id === "compare") && status !== "authenticated") return false;
        return !!document.getElementById(id)?.getClientRects().length;
      });
      const ids = sections.map(([id]) => id);
      setVisible(previous => previous.join() === ids.join() ? previous : ids);
      // Account for both the main header and the mobile city row.
      const offset = (document.querySelector("header.sticky")?.getBoundingClientRect().bottom ?? 60) + 12;
      let next = ids[0] ?? "overview";
      for (const id of ids) {
        if (document.getElementById(id)!.getBoundingClientRect().top <= offset + 4) next = id;
      }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8) next = ids.at(-1) ?? next;
      setActive(next);
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    const observer = new MutationObserver(schedule);
    observer.observe(document.querySelector("[data-listing-detail]") ?? document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["id"] });
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [status]);

  useEffect(() => {
    const button = strip.current?.querySelector<HTMLElement>(`[data-section="${active}"]`);
    if (!button || !strip.current) return;
    const left = button.offsetLeft - strip.current.clientWidth / 2 + button.clientWidth / 2;
    strip.current.scrollTo({ left, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [active]);

  const jump = (id: string) => {
    const section = document.getElementById(id);
    if (!section) return;
    const offset = (document.querySelector("header.sticky")?.getBoundingClientRect().bottom ?? 60) + 12;
    window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY - offset, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    setActive(id);
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-2px_8px_#00000014] lg:hidden">
      <nav aria-label="Listing sections" ref={strip} className="relative overflow-x-auto bg-black text-xs text-white scrollbar-none">
        <div className="flex w-max min-w-full justify-between gap-4 px-3 py-2.5">
          {SECTIONS.filter(([id]) => visible.includes(id)).map(([id, label]) => <button key={id} type="button" data-section={id} onClick={() => jump(id)} aria-current={active === id ? "location" : undefined} className={cn("shrink-0 border-b-2 border-transparent pb-1 whitespace-nowrap", active === id && "border-white font-semibold")}>{label}</button>)}
        </div>
      </nav>
    </div>
  );
}
