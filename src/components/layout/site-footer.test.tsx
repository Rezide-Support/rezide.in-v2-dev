import { renderToString } from "react-dom/server";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { SiteFooter } from "./site-footer";

vi.mock("next/link", () => ({
  default: ({ prefetch, ...props }: ComponentProps<"a"> & { prefetch?: boolean }) => <a data-prefetch={String(prefetch)} {...props} />,
}));

describe("SiteFooter logo (PERF-42)", () => {
  it("loads at once but isn't preloaded, so it doesn't compete with the page's hero image", () => {
    const doc = new DOMParser().parseFromString(renderToString(<html><body><SiteFooter /></body></html>), "text/html");
    expect(doc.head.querySelector('link[rel="preload"][as="image"]')).toBeNull();
    const logo = doc.querySelector('img[alt="Rezide"]');
    expect([logo?.getAttribute("loading"), logo?.getAttribute("fetchpriority")]).toEqual(["eager", "low"]);
  });
});

describe("SiteFooter links (PERF-64)", () => {
  it("loads a linked page on a click, not when the footer comes into view", () => {
    const doc = new DOMParser().parseFromString(renderToString(<SiteFooter />), "text/html");
    const links = [...doc.querySelectorAll('nav[aria-label="Footer"] a')];
    expect(links.map(link => link.getAttribute("href"))).toEqual(expect.arrayContaining(["/about", "/privacy-policy", "/terms-conditions"]));
    expect(links.filter(link => link.getAttribute("data-prefetch") !== "false")).toEqual([]);
  });
});
