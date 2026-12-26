import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SiteFooter } from "./site-footer";

describe("SiteFooter logo (PERF-42)", () => {
  it("loads at once but isn't preloaded, so it doesn't compete with the page's hero image", () => {
    const doc = new DOMParser().parseFromString(renderToString(<html><body><SiteFooter /></body></html>), "text/html");
    expect(doc.head.querySelector('link[rel="preload"][as="image"]')).toBeNull();
    const logo = doc.querySelector('img[alt="Rezide"]');
    expect([logo?.getAttribute("loading"), logo?.getAttribute("fetchpriority")]).toEqual(["eager", "low"]);
  });
});
