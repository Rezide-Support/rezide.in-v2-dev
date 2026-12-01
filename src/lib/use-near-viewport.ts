"use client";

import { useEffect, useState, type RefObject } from "react";

/**
 * True once the element has come within `margin` of the viewport, and stays true after that.
 * For loading a card's extra data only when the card is about to be seen (incident review FE-8).
 * Where IntersectionObserver isn't available it is true at once, so nothing is left unloaded.
 */
export function useNearViewport(ref: RefObject<Element | null>, margin = "300px"): boolean {
  const [near, setNear] = useState(false);
  const supported = typeof IntersectionObserver !== "undefined";
  useEffect(() => {
    const element = ref.current;
    if (near || !supported || !element) return;
    // Rails scroll sideways, so the margin applies on every side.
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: margin },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, margin, near, supported]);
  return near || !supported;
}
