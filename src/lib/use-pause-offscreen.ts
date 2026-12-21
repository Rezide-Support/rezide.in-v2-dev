"use client";

import { useEffect, type RefObject } from "react";

/**
 * Marks `ref`'s element with `data-offscreen` while none of it is on screen, so CSS can pause its
 * endless animations there (globals.css pauses the Ken Burns photo, PERF-27). Nothing re-renders:
 * the attribute is set on the element directly, and only while it is scrolled out of view.
 * Without IntersectionObserver the element is never marked, so the animation simply keeps running.
 */
export function usePauseOffscreen(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      el.toggleAttribute("data-offscreen", !entry.isIntersecting);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      el.removeAttribute("data-offscreen");
    };
  }, [ref]);
}
