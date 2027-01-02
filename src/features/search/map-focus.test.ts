import { describe, expect, it, vi } from "vitest";
import type { MapItem } from "@/services/map-search";
import type { Property } from "@/types/models";
import { clusterArea, clusterMembers, distanceMetres, loadH3, mapItemId, needsH3 } from "./map-focus";
import { escapeHtml, popupHtml, toMapPoints } from "./map-popup";

// Notes when the H3 library is loaded.
const library = vi.hoisted(() => ({ loaded: false }));
vi.mock("h3-js", async (original) => {
  library.loaded = true;
  return original();
});

const CONTEXT = { city: "Mumbai", intent: "buy", category: "homes" } as const;
// A real cell from the Spatial API, and a point inside it.
const CELL = "H3_87608b568ffffff";
const INSIDE = { lat: 19.0694, lng: 72.9119 };

describe("the H3 library (performance audit PERF-70)", () => {
  it("isn't loaded with the map, only when asked for", async () => {
    expect(library.loaded).toBe(false);
    await loadH3();
    expect(library.loaded).toBe(true);
  });

  it("is needed only for an H3 cluster whose bounds the service didn't send", () => {
    const bounds: [number, number, number, number] = [72.8, 19.0, 72.82, 19.02];
    expect(needsH3(CELL)).toBe(true);
    expect(needsH3(CELL, bounds)).toBe(false);
    expect(needsH3("C5982648826.160.373", bounds)).toBe(false);
    expect(needsH3("C5982648826.160.373")).toBe(false);
    expect(needsH3(undefined)).toBe(false);
  });

  it("can be missing: the circle falls back to the grouping radius", () => {
    const area = clusterArea(CELL, [INSIDE.lat, INSIDE.lng], 12);
    expect(area.contains).toBeUndefined();
    expect(area).toEqual(clusterArea("SC_123", [INSIDE.lat, INSIDE.lng], 12));
  });
});

describe("cluster circle", () => {
  it("encloses an H3 cluster's hexagon", async () => {
    const area = clusterArea(CELL, [INSIDE.lat, INSIDE.lng], 12, undefined, await loadH3());
    expect(area.contains?.(INSIDE)).toBe(true);
    expect(area.contains?.({ lat: 19.3, lng: 72.9 })).toBe(false);
    expect(area.radius).toBeGreaterThan(1000);
    expect(area.radius).toBeLessThan(2000);
  });

  it("uses the server member bounds for an exact cluster focus", () => {
    const area = clusterArea("cluster-one", [19, 72], 12, [72.8, 19.0, 72.82, 19.02]);
    expect(area.exact).toBe(true);
    expect(area.center[0]).toBeCloseTo(19.01);
    expect(area.center[1]).toBeCloseTo(72.81);
    expect(area.radius).toBeGreaterThan(distanceMetres(area.center, [19, 72.8]));
  });

  it("falls back to the grouping radius for a Supercluster id", () => {
    const area = clusterArea("SC_123", [19, 72], 12);
    expect(area.contains).toBeUndefined();
    expect(area.center).toEqual([19, 72]);
    expect(area.radius).toBeGreaterThan(0);
    // One zoom in, each pixel covers half the ground.
    expect(clusterArea("SC_123", [19, 72], 13).radius).toBeCloseTo(area.radius / 2);
  });
});

describe("clusterMembers", () => {
  const inside: MapItem = { type: "listing", listingId: "IN", title: "In", ...INSIDE };
  const beside: MapItem = { type: "listing", listingId: "BESIDE", title: "Beside", ...INSIDE };
  const far: MapItem = { type: "listing", listingId: "FAR", title: "Far", lat: 19.3, lng: 72.9 };

  it("keeps what's in the cell, leaving out pins already separate when it was tapped", async () => {
    const area = clusterArea(CELL, [INSIDE.lat, INSIDE.lng], 12, undefined, await loadH3());
    expect(clusterMembers([inside, far], area)).toEqual([inside]);
    expect(clusterMembers([inside, beside, far], area, { count: 1, separate: new Set([mapItemId(beside)]) })).toEqual([inside]);
  });

  it("without a cell, takes the nearest until they add up to the cluster's count", () => {
    const area = { center: [INSIDE.lat, INSIDE.lng] as [number, number], radius: 500 };
    const near: MapItem = { type: "listing", listingId: "NEAR", title: "Near", lat: INSIDE.lat + 0.001, lng: INSIDE.lng };
    expect(clusterMembers([near, inside, far], area, { count: 1, separate: new Set() })).toEqual([inside]);
    expect(clusterMembers([near, inside, far], area, { count: 5, separate: new Set() })).toEqual([inside, near]);
  });

  it("measures distance", () => {
    expect(distanceMetres([19, 72], [19.01, 72])).toBeCloseTo(1112, -1);
  });
});

describe("popups", () => {
  it("escapes what comes from the service", () => {
    expect(escapeHtml(`<img onerror="x">`)).toBe("&lt;img onerror=&quot;x&quot;&gt;");
    const html = popupHtml([{ type: "listing", title: "<script>x</script>", lat: 19, lng: 72 }], CONTEXT);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("links a listing only when its id can open the page", () => {
    const id = "6ae9d0a871b2b4f32b94283e";
    expect(popupHtml([{ type: "listing", listingId: id, title: "A", price: 28000000, bedrooms: 2, area: 900, area_unit: "SQFT", lat: 19, lng: 72 }], CONTEXT)).toMatch(new RegExp(`href="/properties/${id}"[^>]*>View property`));
    expect(popupHtml([{ type: "listing", listingId: "LST1", title: "A", lat: 19, lng: 72 }], CONTEXT)).not.toContain("View property");
    expect(popupHtml([{ type: "listing", title: "A", bedrooms: 2, area: 900, area_unit: "SQFT", lat: 19, lng: 72 }], CONTEXT)).toContain("2 beds · 900 sq.ft");
  });

  it("opens a project's listings, or searches for the project", () => {
    expect(popupHtml([{ type: "project", projectId: "Garodia Palace", count: 2, lat: 19, lng: 72 }], CONTEXT)).toMatch(/searchQuery=Garodia(\+|%20)Palace[^>]*>Explore listings/);
    expect(popupHtml([{ type: "project", projectId: "p", count: 1, lat: 19, lng: 72, listings: [{ listingId: "L", title: "Unit 4" }] }], CONTEXT)).toContain("Unit 4");
  });

  it("puts everything at one spot in one pin", () => {
    const a: MapItem = { type: "listing", listingId: "A", title: "First", lat: 19, lng: 72 };
    const b: MapItem = { type: "listing", listingId: "B", title: "Second", lat: 19, lng: 72 };
    const c: MapItem = { type: "listing", listingId: "C", title: "Third", lat: 20, lng: 72 };
    const points = toMapPoints([a, b, c], CONTEXT, false);
    expect(points).toHaveLength(2);
    expect(points[0].popup?.()).toContain("First");
    expect(points[0].popup?.()).toContain("Second");
  });

  it("builds a pin's popup only when it opens, from the side list as it is then (performance audit PERF-09)", () => {
    const id = "65b0c0ffee00000000000001";
    const item: MapItem = { type: "listing", listingId: id, title: "Pin title", lat: 19, lng: 72 };
    const properties = [{ id: "65b0c0ffee00000000000002" }] as unknown as Property[];
    const find = vi.spyOn(properties, "find");
    const [point] = toMapPoints([item], { ...CONTEXT, properties }, false);
    expect(point.popupHtml).toBeUndefined();
    expect(find).not.toHaveBeenCalled();
    const html = point.popup?.() ?? "";
    expect(find).toHaveBeenCalledTimes(1);
    expect(html).toContain("Pin title");
    expect(html).toMatch(new RegExp(`href="/properties/${id}"[^>]*>View property`));
  });

  it("says a cluster can't split at the deepest zoom", () => {
    const cluster: MapItem = { type: "cluster", clusterId: CELL, count: 3, lat: 19, lng: 72 };
    expect(toMapPoints([cluster], CONTEXT, false)[0]).toMatchObject({ label: "3 listings · tap to zoom", clusterId: CELL });
    expect(toMapPoints([cluster], CONTEXT, true)[0].label).toBe("3 listings · at this exact spot");
  });
});
