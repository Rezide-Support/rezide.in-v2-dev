import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// The browser stand-ins below need jsdom; a test file that runs in Node (`// @vitest-environment node`,
// for server code) skips them.
const browser = typeof window !== "undefined";

afterEach(() => {
  cleanup();
  if (browser) localStorage.clear();
});

if (browser) {
  // jsdom lacks these browser APIs used by Radix and the header.
  if (!window.matchMedia) {
    window.matchMedia = (query: string) =>
      ({ matches: false, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }) as MediaQueryList;
  }
  class RO {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver ??= RO as unknown as typeof ResizeObserver;
  // The Embla carousel (the photo galleries) watches its slides with IntersectionObserver.
  class IO extends RO {
    root = null;
    rootMargin = "";
    thresholds = [];
    takeRecords() {
      return [];
    }
  }
  globalThis.IntersectionObserver ??= IO as unknown as typeof IntersectionObserver;
  Element.prototype.scrollIntoView ??= () => {};
}
