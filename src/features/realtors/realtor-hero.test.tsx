import { render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RealtorHero } from "./realtor-hero";

const DESKTOP = "(width >= 40rem)";
const PHONE = "(width < 40rem)";

describe("RealtorHero banner (PERF-34)", () => {
  it("gives each screen size only its own WebP layers, with a blank pixel on the other size", () => {
    const { container } = render(<RealtorHero />);
    const layers = [...container.querySelectorAll("picture")].map((p) => ({
      src: p.querySelector("img")?.getAttribute("src"),
      blankOn: p.querySelector("source")?.getAttribute("media"),
      blank: p.querySelector("source")?.getAttribute("srcset")?.startsWith("data:image/gif"),
      priority: p.querySelector("img")?.getAttribute("fetchpriority"),
      loading: p.querySelector("img")?.getAttribute("loading"),
    }));
    expect(layers).toEqual([
      { src: "/images/realtors/hero.webp", blankOn: PHONE, blank: true, priority: "high", loading: "eager" },
      { src: "/images/realtors/hero-mobile-base.webp", blankOn: DESKTOP, blank: true, priority: "high", loading: "eager" },
      { src: "/images/realtors/hero-mobile.webp", blankOn: DESKTOP, blank: true, priority: "high", loading: "eager" },
    ]);
    expect(container.querySelector('img[src$=".png"]')).toBeNull();
  });

  it("limits each head preload in the server HTML to the screen size that shows it", () => {
    const html = renderToString(<html><body><RealtorHero /></body></html>);
    const doc = new DOMParser().parseFromString(html, "text/html");
    const preloads = [...doc.head.querySelectorAll('link[rel="preload"][as="image"]')].map((l) => [l.getAttribute("href"), l.getAttribute("media")]);
    expect(preloads).toEqual([
      ["/images/realtors/hero.webp", DESKTOP],
      ["/images/realtors/hero-mobile-base.webp", PHONE],
      ["/images/realtors/hero-mobile.webp", PHONE],
    ]);
  });
});
