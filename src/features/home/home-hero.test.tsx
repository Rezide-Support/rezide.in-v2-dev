import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { use, type ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PropertiesHomeLayout from "@/app/(site)/(properties)/layout";
import ProjectsHomeLayout from "@/app/(site)/projects/(home)/layout";
import { HERO_IMAGES, type HeroKey } from "@/content/media";

/** The page's path, or null while it isn't known yet (the layouts then show their placeholder). */
const page = vi.hoisted(() => ({ path: null as string | null, unknown: new Promise<never>(() => {}) }));
vi.mock("next/navigation", () => ({
  usePathname: () => page.path ?? use(page.unknown),
  useRouter: () => ({ push() {}, prefetch() {} }),
}));

const show = (layout: ReactElement) => render(<QueryClientProvider client={new QueryClient()}>{layout}</QueryClientProvider>);
const properties = <PropertiesHomeLayout params={Promise.resolve({})}>{null}</PropertiesHomeLayout>;
const projects = <ProjectsHomeLayout params={Promise.resolve({})}>{null}</ProjectsHomeLayout>;
/** The banner photos on the page, by file or Unsplash photo name. */
const photos = () => [...document.querySelectorAll(".hero-photo img")].map((img) => decodeURIComponent(img.getAttribute("src") ?? ""));
const name = (key: HeroKey) => /(photo-[\w-]+|\w+-hero)/.exec(HERO_IMAGES[key].src)![0];

describe("the discovery pages' banner (performance audit PERF-94)", () => {
  beforeEach(() => {
    page.path = null;
  });

  it.each([
    ["properties", properties, "Genuine Listings Only!"],
    ["projects", projects, "Homes Every Stage"],
  ])("the %s placeholder has the banner's content but no photo", (_, layout, title) => {
    show(layout);
    expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    expect(photos()).toEqual([]);
  });

  it.each<[string, ReactElement, HeroKey]>([
    ["/", properties, "homes"],
    ["/offices", properties, "offices"],
    ["/land/lease", properties, "land"],
    ["/projects", projects, "uc"],
    ["/projects/ready-to-move", projects, "rtm"],
  ])("%s shows its own photo, and only that one", (path, layout, key) => {
    page.path = path;
    show(layout);
    expect(photos()).toEqual([expect.stringContaining(name(key))]);
  });
});
