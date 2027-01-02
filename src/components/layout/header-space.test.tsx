import { render } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SiteLayout from "@/app/(site)/layout";
import { HeaderSpace } from "./header-space";

const route = vi.hoisted(() => ({ pathname: "/", waiting: false }));
vi.mock("next/navigation", () => ({
  usePathname: () => {
    if (route.waiting) throw new Promise(() => {});
    return route.pathname;
  },
}));
vi.mock("./site-header", () => ({
  SiteHeader: () => {
    throw new Promise(() => {});
  },
}));
vi.mock("./site-footer", () => ({ SiteFooter: () => null }));
vi.mock("@/features/auth/sign-in-modal", () => ({ SignInModal: () => null }));

const rows = (pathname: string) => {
  route.pathname = pathname;
  const { container, unmount } = render(<HeaderSpace />);
  const classes = [...container.querySelectorAll("[data-header-space] > div")].map((row) => row.className);
  unmount();
  return classes;
};

describe("the header's place while it loads (PERF-97)", () => {
  beforeEach(() => Object.assign(route, { pathname: "/", waiting: false }));

  it("is kept above the page's content", () => {
    const { container } = render(<SiteLayout params={Promise.resolve({})}>content</SiteLayout>);
    expect(container.querySelector("[data-header-space] ~ main")).toHaveTextContent("content");
  });

  it("has the header's heights, with the phone differences of /brokers and the team pages", () => {
    expect(rows("/projects")).toEqual([expect.not.stringContaining("max-sm"), "h-11 md:hidden"]);
    expect(rows("/brokers")).toEqual([expect.stringContaining("max-sm:h-[77px]"), "h-11 md:hidden"]);
    expect(rows("/team/someone")).toHaveLength(1);
  });

  it("starts from the usual heights while the path isn't known", () => {
    route.waiting = true;
    const { container } = render(<HeaderSpace />);
    expect(container.querySelectorAll("[data-header-space] > div")).toHaveLength(2);
  });

  it("isn't shown on About, which has no header", () => {
    route.pathname = "/about";
    expect(renderToString(<SiteLayout params={Promise.resolve({})}>content</SiteLayout>)).not.toContain("data-header-space");
  });
});
