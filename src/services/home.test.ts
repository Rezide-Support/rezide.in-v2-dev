import MockAdapter from "axios-mock-adapter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { countLabel } from "@/features/home/rails";
import { api } from "@/lib/api/client";
import { frontendService } from "@/services/frontend-service";
import { cdnImage } from "@/services/property-mapper";
import { loadProjectRail, loadPropertyRail, parseCount, shownCount, toLocality } from "@/services/home";
import { listingUnitTypeCounts } from "@/services/properties";

// The "Type" tab counts from the server's listing index (PERF-01); the rest of the module is real.
vi.mock("@/services/properties", async (actual) => ({
  ...(await actual<typeof import("@/services/properties")>()),
  listingUnitTypeCounts: vi.fn(async () => ({ Shop: 2, Showroom: 9 })),
}));

/* The Rezide backend's home-page endpoints, answered by a test double. Shapes follow live responses. */

const localities = [
  {
    _id: "l1",
    locality: "Lower Parel",
    media: [{ url: "photo1" }, { url: "photo2" }],
    totalProjects: 35,
    totalPropertiesForSale: 88,
    totalPropertiesForRent: 66,
  },
];

describe("counts", () => {
  it("reads the backend's worded counts", () => {
    expect(parseCount("326+ listings")).toEqual({ count: 326, plus: true });
    expect(parseCount("7 listings")).toEqual({ count: 7, plus: false });
    expect(parseCount("3380+ projects")).toEqual({ count: 3380, plus: true });
    expect(parseCount(undefined)).toEqual({ count: 0, plus: false });
  });

  it("words them for a card", () => {
    expect(countLabel(326, true, "listing")).toBe("326+ listings");
    expect(countLabel(1, false, "listing")).toBe("1 listing");
    expect(countLabel(0, false, "project")).toBe("No projects yet");
  });
});

describe("toLocality", () => {
  it("uses the first photo on the CDN", () => {
    expect(toLocality(localities[0])).toEqual({
      name: "Lower Parel",
      image: "https://cdn.rezide.in/images/photo1.jpeg",
      forSale: 88,
      forRent: 66,
      projects: 35,
    });
    expect(toLocality({ locality: "X" }).image).toBeUndefined();
  });
});

describe("home rails", () => {
  let backend: MockAdapter;
  beforeEach(() => {
    backend = new MockAdapter(api);
    backend.onGet("/inventory/project/home-page/locality/city").reply(200, localities);
  });
  afterEach(() => backend.restore());

  const calls = () => backend.history.get.map((r) => `${r.url}${r.params?.subType ? `:${r.params.subType}` : ""}`);

  it("loads the Properties rails for the purpose, one tab at a time, as rezide.in asks for them", async () => {
    // Unit type and BHK send the city too, so their cards count the list they open.
    const listing = (subType: string) => ({ params: { property: "rent", subType, city: "Mumbai" } });
    backend.onGet("/inventory/listing/home-page", { params: { property: "rent", subType: "byBudget", city: "Mumbai", property_type: "home" } }).reply(200, [{ budgetCategory: "Under 50k", min: 0, max: 50000, totalListings: "19+ listings" }, { budgetCategory: "Above 10 Lacs", min: 1000000, max: null, totalListings: "41+ listings" }]);
    backend.onGet("/inventory/listing/home-page", listing("byType")).reply(200, [{ unitType: "Apartment", totalListings: "409+ listings" }]);
    backend.onGet("/inventory/listing/home-page", listing("byBhk")).reply(200, [{ id: "x", bhkType: "2.5 BHK", totalListings: "47+ listings" }]);

    const loc = await loadPropertyRail("rent", "Mumbai", "homes", "loc");
    expect(loc.localities[0].forRent).toBe(66);
    expect(loc.localityCity).toBe("Mumbai");
    expect(await loadPropertyRail("rent", "Mumbai", "homes", "budget")).toEqual({
      budgets: [
        { label: "Under 50k", min: undefined, max: 50000, count: 19, plus: true },
        { label: "Above 10 Lacs", min: 1000000, max: undefined, count: 41, plus: true },
      ],
    });
    expect(await loadPropertyRail("rent", "Mumbai", "homes", "type")).toEqual({ unitTypes: [{ label: "Apartment", count: 409, plus: true }] });
    expect(await loadPropertyRail("rent", "Mumbai", "homes", "size")).toEqual({ bhks: [{ label: "2.5 BHK", count: 47, plus: true }], areas: [] });
  });

  it("asks the backend only for the tab that is opened", async () => {
    backend.onGet("/inventory/listing/home-page").reply(200, []);
    backend.onGet("/inventory/project/home-page/possession").reply(200, []);
    backend.onGet("/inventory/project/home-page/budget").reply(200, []);

    for (const [rail, call] of [["loc", "/inventory/project/home-page/locality/city"], ["budget", "/inventory/listing/home-page:byBudget"], ["type", "/inventory/listing/home-page:byType"], ["size", "/inventory/listing/home-page:byBhk"]] as const) {
      backend.resetHistory();
      await loadPropertyRail("buy", "Mumbai", "homes", rail);
      expect(calls()).toEqual([call]);
    }
    for (const [rail, call] of [["year", "/inventory/project/home-page/possession"], ["budget", "/inventory/project/home-page/budget"], ["loc", "/inventory/project/home-page/locality/city"]] as const) {
      backend.resetHistory();
      await loadProjectRail("Mumbai", "uc", rail);
      expect(calls()).toEqual([call]);
    }
  });

  it("sends the open status to the Budget and Location calls too (count-mismatch report F1/F2)", async () => {
    backend.onGet("/inventory/project/home-page/budget").reply(200, []);
    backend.onGet("/inventory/project/home-page/possession").reply(200, []);
    for (const [tab, status] of [["uc", "Under Construction"], ["rtm", "Ready to Move"], ["nl", "New Launches"]] as const) {
      backend.resetHistory();
      for (const rail of ["year", "budget", "loc"] as const) await loadProjectRail("Mumbai", tab, rail);
      const sent = Object.fromEntries(backend.history.get.map((r) => [r.url?.replace("/inventory/project/home-page/", ""), r.params.status]));
      expect(sent).toEqual({ budget: status, "locality/city": status, possession: status });
    }
  });

  it("asks for each rail by the backend's city name", async () => {
    backend.onGet("/inventory/project/home-page/budget").reply(200, []);
    backend.onGet("/inventory/project/home-page/possession").reply(200, []);
    for (const rail of ["year", "budget", "loc"] as const) await loadProjectRail("Bengaluru", "nl", rail);
    expect(backend.history.get.map((r) => r.params.city)).toEqual(["Bangalore", "Bangalore", "Bangalore"]);
  });

  it("loads a city's localities, and returns none for one the backend doesn't know", async () => {
    backend.reset();
    backend.onGet("/inventory/project/home-page/locality/city", { params: { city: "Nowhere", status: "New Launches" } }).reply(200, []);
    await expect(loadProjectRail("Nowhere", "nl", "loc")).resolves.toEqual({ localities: [], localityCity: "Nowhere" });
  });

  it("never shows another city's localities: a failed per-city call is an error, not Mumbai's cards", async () => {
    backend.reset();
    backend.onGet("/inventory/project/home-page/locality/city").reply(404);
    backend.onGet("/inventory/project/home-page/locality").reply(200, localities);
    await expect(loadProjectRail("Pune", "nl", "loc")).rejects.toBeTruthy();
    expect(backend.history.get.map((r) => r.url)).toEqual(["/inventory/project/home-page/locality/city"]);
  });

  it("copes with an answer that has no rows", async () => {
    backend.reset();
    backend.onGet("/inventory/project/home-page/locality/city").reply(200, { message: "none" });
    await expect(loadProjectRail("Pune", "nl", "loc")).resolves.toEqual({ localities: [], localityCity: "Pune" });
  });

  describe("other categories", () => {
    beforeEach(() => {
      backend.reset();
      backend.onGet("/api/properties/groups").reply(200, { groupBy: "locality", groups: [
        { key: "Khar West", count: 2, projectCount: 0, minPrice: 1, maxPrice: 2, image: "a.jpeg" },
        { key: "Bandra West", count: 9, projectCount: 1, minPrice: 1, maxPrice: 2, image: null },
      ] });
      backend.onGet("/api/properties").reply((config) => [200, { items: [], total: Number(config.params.minArea ?? 0) === 10000 ? 3 : 1, page: 1, perPage: 1, pageCount: 1 }]);
    });

    it("gets budgets by type, and counts locations, types and sizes from real listings", async () => {
      backend.onGet("/inventory/listing/home-page", { params: { property: "sale", subType: "byBudget", city: "Mumbai", property_type: "office" } }).reply(200, [{ budgetCategory: "5 - 10 Cr", min: 50000000, max: 100000000, totalListings: "18+ listings" }]);
      await expect(loadPropertyRail("buy", "Mumbai", "offices", "budget")).resolves.toMatchObject({ budgets: [{ label: "5 - 10 Cr", count: 18, plus: true }] });
      const loc = await loadPropertyRail("buy", "Mumbai", "offices", "loc");
      expect(loc.localityCity).toBe("Mumbai");
      expect(loc.localities.map((l) => [l.name, l.forSale, l.image])).toEqual([["Bandra West", 9, undefined], ["Khar West", 2, "a.jpeg"]]);
      expect((await loadPropertyRail("buy", "Mumbai", "offices", "type")).unitTypes).toEqual([{ label: "Showroom", count: 9, plus: false }, { label: "Shop", count: 2, plus: false }]);
      expect(listingUnitTypeCounts).toHaveBeenLastCalledWith(expect.objectContaining({ city: "Mumbai", intent: "buy", category: "offices", unitTypes: [] }));
      const size = await loadPropertyRail("buy", "Mumbai", "offices", "size");
      expect(size.bhks).toEqual([]);
      expect(size.areas[0]).toMatchObject({ label: "Above 10000 sq ft", count: 3 });
      expect(size.areas).toHaveLength(6);
    });

    it("counts the sizes only when the size tab is opened", async () => {
      await loadPropertyRail("buy", "Mumbai", "offices", "loc");
      expect(calls()).toEqual(["/api/properties/groups"]);
    });

    it("asks for no budgets where the doc has no type", async () => {
      await expect(loadPropertyRail("buy", "Mumbai", "industrial", "budget")).resolves.toEqual({ budgets: [] });
      expect(backend.history.get).toHaveLength(0);
    });
  });

  it("loads the Projects rails for a status with the backend's wording", async () => {
    backend.onGet("/inventory/project/home-page/budget", { params: { city: "Mumbai", status: "Under Construction" } }).reply(200, [{ budgetCategory: "Luxury", min: 100000000, max: 250000000, totalProjects: "278+ projects" }]);
    backend
      .onGet("/inventory/project/home-page/possession", { params: { city: "Mumbai", status: "Under Construction" } })
      .reply(200, [
        { period: "Possession in '26", possessionYear: 2026, totalProjects: "1064+ projects" },
        { period: "Possession Beyond '29", possessionYear: "3+ yr", totalProjects: "698+ projects" },
      ]);

    expect((await loadProjectRail("Mumbai", "uc", "budget")).budgets[0]).toMatchObject({ label: "Luxury", min: 100000000, count: 278, plus: true });
    // The open-ended row has no year to search by.
    expect((await loadProjectRail("Mumbai", "uc", "year")).possession).toEqual([
      { label: "Possession in '26", year: 2026, count: 1064, plus: true },
      { label: "Possession Beyond '29", year: undefined, count: 698, plus: true },
    ]);
    expect((await loadProjectRail("Mumbai", "uc", "loc")).localities[0].projects).toBe(35);
  });

  it("loads the age rail for Ready to Move", async () => {
    backend
      .onGet("/inventory/project/home-page/possession", { params: { city: "Mumbai", status: "Ready to Move" } })
      .reply(200, [{ period: "Ready 1-3 years", startYear: 1, endYear: 3, totalProjects: "957+ projects" }]);
    expect((await loadProjectRail("Mumbai", "rtm", "year")).possession).toEqual([{ label: "Ready 1-3 years", year: undefined, count: 957, plus: true }]);
  });

  it("loads the recency rail for New Launches", async () => {
    backend
      .onGet("/inventory/project/home-page/possession", { params: { city: "Mumbai", status: "New Launches" } })
      .reply(200, [{ period: "Launched 1-3 Months ago", startMonth: 1, endMonth: 3, totalProjects: "25+ projects" }]);
    expect((await loadProjectRail("Mumbai", "nl", "year")).possession).toEqual([{ label: "Launched 1-3 Months ago", year: undefined, count: 25, plus: true }]);
  });
});

describe("home rails from the listings service (the lists' own source)", () => {
  let service: MockAdapter;
  let backend: MockAdapter;
  beforeEach(() => {
    vi.stubEnv("FRONTEND_SERVICE_URL", "http://service.test");
    vi.stubEnv("FRONTEND_SERVICE_ROUTES", "");
    service = new MockAdapter(frontendService);
    backend = new MockAdapter(api);
  });
  afterEach(() => {
    service.restore();
    backend.restore();
    vi.unstubAllEnvs();
  });

  const card = (label: string, total: number, extra: Record<string, unknown> = {}) => ({ label, total, ...shownCount(total), ...extra });

  it("asks one request per tab, with the city, purpose and category, and keeps the service's wording", async () => {
    service.onGet("/v2/customers/listings/rails").reply((config) => {
      const { rail } = config.params;
      if (rail === "type") return [200, { cards: [card("Apartment", 758), card("Villa", 0)] }];
      if (rail === "bhk") return [200, { cards: [card("5+ BHK", 24)] }];
      if (rail === "budget") return [200, { cards: [card("Under 50 Lacs", 0, { min: 0, max: 5_000_000 }), card("Above 10 Cr", 208, { min: 100_000_000 })] }];
      if (rail === "area") return [200, { cards: [card("Above 10,000 sq ft", 3, { min: 10_000 })] }];
      return [200, { cards: [card("BKC", 130, { image: "bkc.jpeg" })] }];
    });

    expect(await loadPropertyRail("buy", "Pune", "homes", "type")).toEqual({ unitTypes: [{ label: "Apartment", count: 743, plus: true }, { label: "Villa", count: 0, plus: false }] });
    expect(await loadPropertyRail("buy", "Pune", "homes", "size")).toEqual({ bhks: [{ label: "5+ BHK", count: 24, plus: true }], areas: [] });
    expect(await loadPropertyRail("buy", "Pune", "homes", "budget")).toEqual({
      budgets: [
        { label: "Under 50 Lacs", min: undefined, max: 5_000_000, count: 0, plus: false },
        { label: "Above 10 Cr", min: 100_000_000, max: undefined, count: 193, plus: true },
      ],
    });
    expect(await loadPropertyRail("rent", "Pune", "offices", "size")).toEqual({ bhks: [], areas: [{ label: "Above 10,000 sq ft", min: 10_000, max: undefined, count: 3, plus: false }] });
    const loc = await loadPropertyRail("buy", "Pune", "offices", "loc");
    expect(loc.localityCity).toBe("Pune");
    expect(loc.localities[0]).toMatchObject({ name: "BKC", forSale: 130, shown: { count: 115, plus: true } });

    const sent = service.history.get.map((r) => r.params);
    expect(sent).toEqual([
      { city: "Pune", purpose: "sale", category: "home", rail: "type" },
      { city: "Pune", purpose: "sale", category: "home", rail: "bhk" },
      { city: "Pune", purpose: "sale", category: "home", rail: "budget" },
      { city: "Pune", purpose: "rent", category: "office", rail: "area" },
      { city: "Pune", purpose: "sale", category: "office", rail: "locality" },
    ]);
    // Nothing else: no city download, no per-band searches, no backend rail calls.
    expect(backend.history.get).toHaveLength(0);
    expect(backend.history.post).toHaveLength(0);
  });

  it("serves homes' Location tab from the service too, with the localities' photos", async () => {
    service.onGet("/v2/customers/listings/rails").reply(200, { cards: [card("Kothrud", 130, { image: "kothrud-key" }), card("Baner", 4)] });
    const loc = await loadPropertyRail("rent", "Pune", "homes", "loc");
    expect(loc).toMatchObject({
      localities: [
        { name: "Kothrud", image: cdnImage("kothrud-key"), forSale: 130, forRent: 130, shown: { count: 115, plus: true } },
        { name: "Baner", image: undefined, forRent: 4, shown: { count: 4, plus: false } },
      ],
      localityCity: "Pune",
    });
    expect(service.history.get.map((r) => r.params)).toEqual([{ city: "Pune", purpose: "rent", category: "home", rail: "locality" }]);
    // The v1 locality endpoint is no longer asked.
    expect(backend.history.get).toHaveLength(0);
  });
});

describe("shownCount", () => {
  it("words counts as the project cards do", () => {
    expect([1, 10, 11, 115, 116, 1188].map(shownCount)).toEqual([
      { count: 1, plus: false },
      { count: 10, plus: false },
      { count: 11, plus: true },
      { count: 115, plus: true },
      { count: 101, plus: true },
      { count: 1173, plus: true },
    ]);
  });
});
