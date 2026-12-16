import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getProperties } from "@/app/api/properties/route";
import { resetRequestPolicy, type BBox } from "@/services/map-request-policy";
import { BoundaryNotFoundError, SPATIAL_API_URL, boundaryFilter, encodePolygon, fetchCityBoundary, searchMap } from "@/services/map-search";
import { MAX_DRAW_VERTICES, drawnPolygon, ringArea, simplifyPath, type ScreenPoint } from "./map-draw";

/* The map's active area: the city boundary or a drawn shape, sent to the Spatial Search service. */

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
const circle = (n: number, r = 100, jitter = 0): ScreenPoint[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 2 * Math.PI;
    const wobble = jitter * Math.sin(i * 7.3);
    return { x: 200 + (r + wobble) * Math.cos(a), y: 200 + (r + wobble) * Math.sin(a) };
  });

describe("drawnPolygon", () => {
  it("treats a tap or a short stroke as no area", () => {
    expect(drawnPolygon([{ x: 10, y: 10 }])).toBeNull();
    expect(drawnPolygon([{ x: 10, y: 10 }, { x: 60, y: 10 }, { x: 110, y: 10 }])).toBeNull();
    expect(drawnPolygon(circle(40, 10))).toBeNull();
  });

  it("turns a long freehand trace into a small polygon that keeps its shape", () => {
    const trace = circle(2000, 150, 1.5);
    const ring = drawnPolygon(trace)!;
    expect(ring.length).toBeGreaterThanOrEqual(3);
    expect(ring.length).toBeLessThanOrEqual(MAX_DRAW_VERTICES);
    // Within a few percent of the traced circle's area.
    expect(ringArea(ring) / (Math.PI * 150 * 150)).toBeGreaterThan(0.95);
    // Closed implicitly: the first point isn't repeated at the end.
    expect(ring.at(-1)).not.toEqual(ring[0]);
  });

  it("respects a tighter vertex budget", () => {
    expect(drawnPolygon(circle(500, 150), 12)!.length).toBeLessThanOrEqual(12);
  });

  it("simplifyPath keeps both ends and drops points on a straight line", () => {
    const line = Array.from({ length: 20 }, (_, i) => ({ x: i * 10, y: 0 }));
    expect(simplifyPath(line, 1)).toEqual([line[0], line[19]]);
  });
});

describe("boundaryFilter", () => {
  it("sends the city only once its boundary has loaded, a drawn shape as lng,lat pairs, and nothing for none", () => {
    expect(boundaryFilter({ kind: "city" }, "Mumbai", true)).toEqual({ cityBoundary: "Mumbai" });
    expect(boundaryFilter({ kind: "city" }, "Mumbai", false)).toEqual({});
    expect(boundaryFilter({ kind: "none" }, "Mumbai", true)).toEqual({});
    expect(boundaryFilter({ kind: "polygon", points: [[19, 72.8], [19, 72.9], [19.1, 72.85]] }, "Mumbai", true)).toEqual({
      polygon: "72.800000,19.000000;72.900000,19.000000;72.850000,19.100000",
    });
    expect(encodePolygon([[19.123456789, 72.1]])).toBe("72.100000,19.123457");
  });
});

describe("the map's area in requests", () => {
  let fetchMock: ReturnType<typeof vi.spyOn>;
  const view = { bbox: [72.8, 19.0, 72.9, 19.1] as BBox, zoom: 12 };
  beforeEach(() => {
    resetRequestPolicy();
    fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () => ok({ success: true, data: { count: 0, items: [] } }));
  });
  afterEach(() => fetchMock.mockRestore());

  const sent = (call: number) => new URL(String(fetchMock.mock.calls[call][0])).searchParams;

  it("searchMap sends the boundary, and a different boundary is never served from another's cache", async () => {
    await searchMap({ ...view, cityBoundary: "Mumbai" });
    await searchMap({ ...view, polygon: "72.8,19;72.9,19;72.85,19.1" });
    await searchMap(view);
    await searchMap({ ...view, cityBoundary: "Mumbai" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(sent(0).get("cityBoundary")).toBe("Mumbai");
    expect(sent(1).get("polygon")).toBe("72.8,19;72.9,19;72.85,19.1");
    expect(sent(2).has("cityBoundary") || sent(2).has("polygon")).toBe(false);
  });

  it("the map list route passes the boundary on, and rejects a malformed one", async () => {
    const base = "http://localhost/api/properties?city=Mumbai&intent=buy&type=homes&bbox=72.8,19,72.9,19.1&mapZoom=12";
    const listed = await getProperties(new Request(`${base}&cityBoundary=Mumbai`));
    expect(listed.status).toBe(200);
    expect(sent(0).get("cityBoundary")).toBe("Mumbai");

    const drawn = await getProperties(new Request(`${base}&polygon=${encodeURIComponent("72.81,19.01;72.89,19.01;72.85,19.09")}`));
    expect(drawn.status).toBe(200);
    expect(sent(1).get("polygon")).toBe("72.81,19.01;72.89,19.01;72.85,19.09");

    expect((await getProperties(new Request(`${base}&polygon=1,2;3,4`))).status).toBe(400);
    expect((await getProperties(new Request(`${base}&cityBoundary=${encodeURIComponent("<script>")}`))).status).toBe(400);
  });

  it("fetchCityBoundary returns the geometry, and says when a city has none", async () => {
    const boundary = { city: "Mumbai", name: "Mumbai", displayName: "Mumbai", osmId: "R1", level: "city", bbox: [72.7, 18.8, 73, 19.3], geometry: { type: "Polygon", coordinates: [[[72.7, 18.8], [73, 18.8], [73, 19.3], [72.7, 18.8]]] } };
    fetchMock.mockImplementationOnce(async () => ok({ success: true, data: boundary }));
    await expect(fetchCityBoundary("Mumbai")).resolves.toMatchObject({ osmId: "R1", geometry: { type: "Polygon" } });
    expect(String(fetchMock.mock.calls[0][0])).toBe(`${SPATIAL_API_URL}/v1/locations/boundary?city=Mumbai&v=2`);

    fetchMock.mockImplementationOnce(async () => new Response(JSON.stringify({ success: false }), { status: 404 }));
    await expect(fetchCityBoundary("Nowhere")).rejects.toBeInstanceOf(BoundaryNotFoundError);

    fetchMock.mockImplementationOnce(async () => new Response("down", { status: 503 }));
    await expect(fetchCityBoundary("Pune")).rejects.not.toBeInstanceOf(BoundaryNotFoundError);
  });
});
