import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Property } from "@/types/models";
import { ListingLocality } from "./listing-locality";

// The real map library, over a stand-in for Google's own script that records what the page does with it.
vi.mock("@react-google-maps/api", async (original) => ({ ...(await original<typeof import("@react-google-maps/api")>()), useLoadScript: () => ({ isLoaded: true }) }));

type Point = { lat: number; lng: number };
class FakeObject {
  listeners: Record<string, () => void> = {};
  constructor(public options: Record<string, unknown> = {}) {}
}
// Setters the library calls that these tests don't look at.
for (const name of ["Animation", "Clickable", "Cursor", "Draggable", "Icon", "Label", "Opacity", "Options", "Position", "Shape", "Visible", "ZIndex"]) {
  Object.defineProperty(FakeObject.prototype, `set${name}`, { value() {} });
}
let maps: FakeMap[] = [];
let pins: Set<FakeMarker>;
let popups: Set<FakePopup>;
class FakeMap extends FakeObject {
  center?: Point;
  zoom?: number;
  fitted: Point[][] = [];
  constructor() {
    super();
    maps.push(this);
  }
  setCenter(center: Point) { this.center = center; }
  setZoom(zoom: number) { this.zoom = zoom; }
  fitBounds(bounds: FakeBounds) { this.fitted.push(bounds.points); }
}
class FakeBounds {
  points: Point[] = [];
  extend(point: Point) { this.points.push(point); }
}
class FakeMarker extends FakeObject {
  constructor(options: Record<string, unknown>) {
    super(options);
    pins.add(this);
  }
  setMap(map: unknown) { if (!map) pins.delete(this); }
  setTitle(title: string) { this.options.title = title; }
}
class FakePopup extends FakeObject {
  setContent() {}
  getPosition() { return {}; }
  open() { popups.add(this); }
  close() { popups.delete(this); }
}

const landmark = (id: string, name: string, latitude: number) => ({ _id: id, placeName: name, latitude, longitude: 72.8, distance: 1, icon: "/pin.svg" });
const BY_CATEGORY: Record<string, unknown[]> = {
  school: [landmark("s1", "City School", 19.1), landmark("s2", "Hill School", 19.2)],
  hospital: [landmark("h1", "City Hospital", 19.3)],
  airport: [],
};
const property = { id: "1", projectId: "67f0e8445817e6ef8d80f822", projectLocality: { name: "Lalbaug", coords: [19.12, 72.91] } } as Property;
const pinNames = () => [...pins].map((pin) => pin.options.title).sort();
const choose = (name: string) => userEvent.click(screen.getByRole("button", { name }));

describe("the listing page's landmark map (performance audit PERF-58)", () => {
  const original = globalThis.IntersectionObserver;
  let release: (() => void) | undefined;
  beforeEach(async () => {
    maps = [];
    pins = new Set();
    popups = new Set();
    release = undefined;
    globalThis.IntersectionObserver = undefined as unknown as typeof IntersectionObserver;
    vi.stubEnv("NEXT_PUBLIC_GOOGLE_MAPS_API_KEY", "test-key");
    vi.stubGlobal("google", { maps: { Map: FakeMap, Marker: FakeMarker, InfoWindow: FakePopup, LatLngBounds: FakeBounds, Size: class {}, Point: class {}, event: { addListener: (target: FakeObject, name: string, listener: () => void) => { target.listeners[name] = listener; return {}; }, removeListener() {} } } });
    vi.stubGlobal("fetch", vi.fn(async (input: string) => {
      const category = /category=(\w+)/.exec(String(input))?.[1];
      // Hospitals wait until the test lets them through, to see the map while they load.
      if (category === "hospital") await new Promise<void>((resolve) => (release = resolve));
      return new Response(JSON.stringify(category ? BY_CATEGORY[category] : { image: "" }));
    }));
    render(<QueryClientProvider client={new QueryClient()}><ListingLocality property={property} /></QueryClientProvider>);
    await waitFor(() => expect(pinNames()).toEqual(["City School", "Hill School"]));
  });
  afterEach(() => {
    globalThis.IntersectionObserver = original;
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("keeps one map when the category changes, and moves it to the new pins once they arrive", async () => {
    const [map] = maps;
    await waitFor(() => expect(map.fitted).toEqual([[{ lat: 19.1, lng: 72.8 }, { lat: 19.2, lng: 72.8 }]]));
    await choose("Hospitals");
    // Loading: the old pins are gone and the map hasn't moved.
    expect(pinNames()).toEqual([]);
    expect(map.fitted).toHaveLength(1);
    await act(async () => release?.());
    await waitFor(() => expect(pinNames()).toEqual(["City Hospital"]));
    expect(maps).toHaveLength(1);
    expect(map.fitted.at(-1)).toEqual([{ lat: 19.3, lng: 72.8 }]);
    // Back to a category already loaded.
    await choose("Schools");
    expect(pinNames()).toEqual(["City School", "Hill School"]);
    expect(map.fitted).toHaveLength(3);
    expect(maps).toHaveLength(1);
  });

  it("shows the property's surroundings for a category without landmarks", async () => {
    await choose("Airports");
    expect(await screen.findByText("No landmarks found.")).toBeInTheDocument();
    expect(pinNames()).toEqual([]);
    expect(maps.at(-1)).toMatchObject({ center: { lat: 19.12, lng: 72.91 }, zoom: 14 });
  });

  it("closes the open pin's details when the category changes", async () => {
    const [pin] = pins;
    act(() => pin.listeners.click());
    await waitFor(() => expect(popups.size).toBe(1));
    await choose("Airports");
    await waitFor(() => expect(popups.size).toBe(0));
    await choose("Schools");
    expect(popups.size).toBe(0);
  });
});
