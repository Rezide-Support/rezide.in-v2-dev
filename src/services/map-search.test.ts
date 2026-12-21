import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mapStartFor, toMapPoint } from "@/features/search/use-map-markers";
import { containsBbox, expandBbox, readCache, resetRequestPolicy, shared, writeCache, type BBox } from "@/services/map-request-policy";
import { defaultPropertyCriteria, parsePropertyCriteria, serializePropertyCriteria } from "@/features/search/criteria";
import { SPATIAL_API_URL, itemPrice, mapFiltersFor, spatialCriteriaFor, openableListingId, searchMap } from "@/services/map-search";

/* The Spatial Search API, answered by a stubbed fetch. Behaviour follows GeoEstate's map search. */

const view = { bbox: [72.9, 19.07, 72.92, 19.09] as BBox, zoom: 14 };
const items = [
  { type: "listing", listingId: "IN", title: "Inside", price: 15000000, lat: 19.08, lng: 72.91 },
  { type: "cluster", clusterId: "H3_X", count: 4, lat: 19.085, lng: 72.915 },
  { type: "listing", listingId: "OUTSIDE", title: "Outside", lat: 19.095, lng: 72.925 },
];
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

describe("searchMap", () => {
  let fetchMock: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    resetRequestPolicy();
    fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => ok({ success: true, data: { zoom: 14, count: 3, items } }));
  });
  afterEach(() => fetchMock.mockRestore());

  it("calls /search-hybrid straight from the browser with a padded, grid-snapped bbox, and keeps only the view", async () => {
    const result = await searchMap(view);
    expect(fetchMock).toHaveBeenCalledOnce();
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(`${url.origin}${url.pathname}`).toBe(`${SPATIAL_API_URL}/v1/locations/search-hybrid`);
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ zoom: "14", radius: "64", limit: "5000" });
    const sent = url.searchParams.get("bbox")!.split(",").map(Number) as BBox;
    expect(containsBbox(sent, view.bbox)).toBe(true);
    expect(result.items.map((i) => (i.type === "cluster" ? i.clusterId : i.type === "listing" ? i.listingId : ""))).toEqual(["IN", "H3_X"]);
    expect(result.count).toBe(3);
  });

  it("reuses a cached response for a view inside it, and skips the cache when asked", async () => {
    await searchMap(view);
    await searchMap({ bbox: [72.905, 19.075, 72.915, 19.085], zoom: 14 });
    expect(fetchMock).toHaveBeenCalledOnce();
    await searchMap(view, undefined, { fresh: true });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("keeps focused-cluster responses separate from the viewport cache", async () => {
    await searchMap(view);
    await searchMap({ ...view, focus: "cluster-one" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const request = new URL(String(fetchMock.mock.calls[1][0]));
    expect(request.searchParams.get("focus")).toBe("cluster-one");
    expect(request.searchParams.get("mapMaxZoom")).toBe("18");
    await searchMap({ ...view, focus: "cluster-one" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("maps UI filters to the backend names and preserves a zero budget", async () => {
    const filters = mapFiltersFor({ category: "offices", intent: "rent", budgetMin: 0, budgetMax: 500000 });
    expect(filters).toEqual({ type: "office", intend: "rent", minPrice: 0, maxPrice: 500000 });
    await searchMap({ ...view, ...filters, focus: "parent>child" });
    const params = new URL(String(fetchMock.mock.calls[0][0])).searchParams;
    expect(Object.fromEntries(params)).toMatchObject({ type: "office", intend: "rent", minPrice: "0", maxPrice: "500000", focus: "parent>child" });
  });

  it("isolates cached results by property type, intent and budget", async () => {
    await searchMap({ ...view, type: "home", intend: "buy" });
    await searchMap({ ...view, type: "office", intend: "buy" });
    await searchMap({ ...view, type: "home", intend: "rent" });
    await searchMap({ ...view, type: "home", intend: "buy", maxPrice: 100000 });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    await searchMap({ ...view, type: "home", intend: "buy" });
    expect(fetchMock).toHaveBeenCalledTimes(4);
    const params = new URL(String(fetchMock.mock.calls[0][0])).searchParams;
    expect(params.has("minPrice")).toBe(false);
    expect(params.has("maxPrice")).toBe(false);
  });

  it("sends the supported groups as comma-separated labels on map movement and focused searches", async () => {
    const criteria = defaultPropertyCriteria({ unitTypes: ["Villa", "Apartment"], bhk: ["3 BHK", "2 BHK"], furnishing: ["650eb6cda1a78c56b3fac97d", "650eb6b2a1a78c56b3fac96e"], media: ["Video", "Photo", "VR Tour"] });
    const filters = mapFiltersFor(criteria);
    const expected = { propertyType: "Apartment,Villa", bhk: "2 BHK,3 BHK", furnishing: "Fully Furnished,Semi Furnished", listingWith: "Photo,VR Tour,Video" };
    await searchMap({ ...view, ...filters });
    await searchMap({ ...view, zoom: 15, ...filters, focus: "filtered-cluster" });
    for (const call of fetchMock.mock.calls) {
      const params = new URL(String(call[0])).searchParams;
      expect(Object.fromEntries(params)).toMatchObject(expected);
      for (const unsupported of ["availability", "bathrooms", "balconies", "parkings"]) expect(params.has(unsupported)).toBe(false);
    }
  });

  it.each(["propertyType", "bhk", "furnishing", "listingWith"] as const)("isolates cached results by %s", async key => {
    await searchMap(view);
    await searchMap({ ...view, [key]: "selected" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await searchMap({ ...view, [key]: "selected" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(new URL(String(fetchMock.mock.calls[0][0])).searchParams.has(key)).toBe(false);
  });

  it("restores map choices from the URL and removes unsupported directory filters", () => {
    const original = defaultPropertyCriteria({ view: "map", unitTypes: ["Apartment"], bhk: ["2 BHK"], availability: ["659302fcd10433fa2dbb7c8a"], parking: [">4"], bathrooms: ["2"], balconies: ["1"], localities: ["Parel"], furnishing: ["Fully Furnished"], media: ["Video"], areaMin: 900 });
    const restored = spatialCriteriaFor(parsePropertyCriteria(serializePropertyCriteria(original)));
    expect(restored).toMatchObject({ unitTypes: ["Apartment"], bhk: ["2 BHK"], furnishing: ["650eb6cda1a78c56b3fac97d"], media: ["Video"], availability: [], parking: [], bathrooms: [], balconies: [], localities: [], areaMin: undefined });
  });

  it("asks for the deepest split at the deepest map zoom", async () => {
    await searchMap({ bbox: view.bbox, zoom: 18 });
    expect(new URL(String(fetchMock.mock.calls[0][0])).searchParams.get("zoom")).toBe("24");
  });

  it("explains a rate limit and an error response", async () => {
    fetchMock.mockImplementationOnce(async () => new Response("{}", { status: 429, headers: { "Retry-After": "1" } }));
    await expect(searchMap(view)).rejects.toThrow(/Too many map searches/);
    resetRequestPolicy();
    fetchMock.mockImplementationOnce(async () => ok({ success: false, message: "bbox must be west,south,east,north" }));
    await expect(searchMap(view)).rejects.toThrow("bbox must be west,south,east,north");
  });

  it("flags a view that hit the service's limit", async () => {
    fetchMock.mockImplementationOnce(async () => ok({ success: true, data: { count: 5000, items } }));
    await expect(searchMap(view)).resolves.toMatchObject({ capped: true });
  });
});

describe("request policy", () => {
  beforeEach(() => resetRequestPolicy());

  it("pads and snaps bounds so nearby views make the same request", () => {
    expect(expandBbox([72.9, 19.07, 72.92, 19.09], 14)).toEqual(expandBbox([72.901, 19.071, 72.921, 19.091], 14));
    expect(expandBbox([-179.9, -89.9, 179.9, 89.9], 2)).toEqual([-180, -90, 180, 90]);
  });

  it("serves a cached view only within the same endpoint and zoom", () => {
    writeCache("s|14", [72, 19, 73, 20], "hit");
    expect(readCache("s|14", [72.1, 19.1, 72.9, 19.9])).toBe("hit");
    expect(readCache("s|15", [72.1, 19.1, 72.9, 19.9])).toBeNull();
    expect(readCache("s|14", [71, 19, 73, 20])).toBeNull();
  });
});

describe("map searches waiting for request budget (performance audit PERF-12)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetRequestPolicy();
  });
  afterEach(() => vi.useRealTimers());
  /** Uses up the burst, so the next search waits for budget (one every 2 seconds). */
  const useBurst = async () => {
    for (let i = 0; i < 8; i++) await shared(`burst-${i}`, async () => i, { budget: true });
  };
  const caller = () => new AbortController();

  it("drops a superseded search before it is sent, so the latest view gets the next budget", async () => {
    await useBurst();
    const old = caller();
    const runOld = vi.fn(async () => "old");
    const oldSearch = shared("old", runOld, { signal: old.signal, budget: true });
    const runLatest = vi.fn(async () => "latest");
    const latest = shared("latest", runLatest, { signal: caller().signal, budget: true });
    old.abort(new DOMException("Moved on", "AbortError"));
    await expect(oldSearch).rejects.toMatchObject({ name: "AbortError" });
    await vi.advanceTimersByTimeAsync(2000);
    await expect(latest).resolves.toBe("latest");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(runOld).not.toHaveBeenCalled();
  });

  it("still sends a search another view is waiting for", async () => {
    await useBurst();
    const run = vi.fn(async () => "shared");
    const first = caller();
    const leaving = shared("same", run, { signal: first.signal, budget: true });
    const staying = shared("same", run, { signal: caller().signal, budget: true });
    first.abort();
    await expect(leaving).rejects.toBeDefined();
    await vi.advanceTimersByTimeAsync(2000);
    await expect(staying).resolves.toBe("shared");
    expect(run).toHaveBeenCalledOnce();
  });

  it("keeps a search a caller without a signal waits for", async () => {
    await useBurst();
    const run = vi.fn(async () => "kept");
    const leaving = caller();
    shared("kept", run, { signal: leaving.signal, budget: true }).catch(() => undefined);
    const keeper = shared("kept", run, { budget: true });
    leaving.abort();
    await vi.advanceTimersByTimeAsync(2000);
    await expect(keeper).resolves.toBe("kept");
    expect(run).toHaveBeenCalledOnce();
  });

  it("lets a sent search finish for the cache, and starts a dropped one afresh when asked again", async () => {
    let finish!: (value: string) => void;
    const run = vi.fn(() => new Promise<string>((resolve) => (finish = resolve)));
    const sentCaller = caller();
    const sent = shared("sent", run, { signal: sentCaller.signal, budget: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(run).toHaveBeenCalledOnce();
    sentCaller.abort();
    await expect(sent).rejects.toBeDefined();
    // Still the same request in flight: a caller joining now shares its answer.
    const joined = shared("sent", run, { budget: true });
    finish("done");
    await expect(joined).resolves.toBe("done");
    expect(run).toHaveBeenCalledOnce();

    resetRequestPolicy();
    await useBurst();
    const dropped = caller();
    const again = vi.fn(async () => "again");
    shared("again", again, { signal: dropped.signal, budget: true }).catch(() => undefined);
    dropped.abort();
    const retry = shared("again", again, { signal: caller().signal, budget: true });
    await vi.advanceTimersByTimeAsync(2000);
    await expect(retry).resolves.toBe("again");
    expect(again).toHaveBeenCalledOnce();
  });
});

describe("markers", () => {
  it("reads prices passed through as numbers or text, and links only openable listings", () => {
    expect(itemPrice("2,80,00,000")).toBe(28000000);
    expect(itemPrice("on request")).toBeUndefined();
    expect(openableListingId("6aeb0ac671b2b4f32bb95568")).toBe("6aeb0ac671b2b4f32bb95568");
    expect(openableListingId("LST5634248")).toBeUndefined();
  });

  it("shows clusters as counts, projects by name, listings by price", () => {
    expect(toMapPoint({ type: "cluster", clusterId: "H3_1", count: 6, lat: 19, lng: 72 }, 0)).toMatchObject({ kind: "cluster", count: 6, label: "6 listings · tap to zoom" });
    expect(toMapPoint({ type: "project", projectId: "Garodia Palace", count: 2, lat: 19, lng: 72 }, 1)).toMatchObject({ kind: "project", count: 2, label: "Garodia Palace · 2 listings · tap to zoom" });
    expect(toMapPoint({ type: "listing", listingId: "LST1", title: "2 BHK", price: 28000000, lat: 19, lng: 72 }, 2)).toMatchObject({
      kind: "listing",
      label: "₹ 2.8 Cr",
      href: undefined,
    });
  });

  it("opens the map on the city, or on India when the city is unknown", () => {
    expect(mapStartFor("Mumbai")).toEqual({ center: [19.076, 72.8777], zoom: 12 });
    expect(mapStartFor("Nowhere").zoom).toBe(5);
  });
});
