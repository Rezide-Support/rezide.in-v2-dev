import { describe, expect, it } from "vitest";
import type { MapPoint } from "./leaflet-map";
import { highlightIndex, markersWithId, syncMarkers, type MarkerEntry } from "./marker-sync";

const pin = (id: string, extra: Partial<MapPoint> = {}): MapPoint => ({ id, position: [19.1, 72.9], label: "₹1 Cr", title: id, kind: "listing", ...extra });

/** A fake map: markers are numbered as they're made, and removals are recorded. */
function fakeMap() {
  const live = new Map<string, MarkerEntry<number>>();
  let made = 0;
  const removed: number[] = [];
  const sync = (points: MapPoint[]) => syncMarkers(live, points, () => ++made, (marker) => removed.push(marker));
  const onMap = () => [...live.values()].map((e) => e.marker);
  return { live, sync, removed, onMap, made: () => made };
}

describe("map markers follow the points, touching only what changed (performance audit PERF-09)", () => {
  it("adds every marker the first time", () => {
    const map = fakeMap();
    expect(map.sync([pin("a"), pin("b"), pin("c")])).toEqual({ added: 3, removed: 0 });
    expect(map.onMap()).toEqual([1, 2, 3]);
  });

  it("keeps unchanged markers when the same points come again in a new list", () => {
    const map = fakeMap();
    map.sync([pin("a"), pin("b")]);
    expect(map.sync([pin("a"), pin("b")])).toEqual({ added: 0, removed: 0 });
    expect(map.made()).toBe(2);
    expect(map.removed).toEqual([]);
  });

  it("adds and removes only the hovered pin revealed from a cluster", () => {
    const map = fakeMap();
    const base = [pin("cluster", { kind: "cluster", count: 12 }), pin("b")];
    map.sync(base);
    expect(map.sync([...base, pin("hovered")])).toEqual({ added: 1, removed: 0 });
    expect(map.sync(base)).toEqual({ added: 0, removed: 1 });
    expect(map.removed).toEqual([3]);
    expect(map.onMap()).toEqual([1, 2]);
  });

  it("rebuilds a marker whose price, position, count, title or popup changed, and only that one", () => {
    const changes: Partial<MapPoint>[] = [{ label: "₹2 Cr" }, { position: [19.2, 72.9] }, { count: 3 }, { title: "New" }, { popupHtml: "<p>new</p>" }, { kind: "project" }];
    for (const change of changes) {
      const map = fakeMap();
      map.sync([pin("a"), pin("b")]);
      expect(map.sync([pin("a", change), pin("b")])).toEqual({ added: 1, removed: 1 });
      expect(map.removed).toEqual([1]);
      expect(map.onMap().sort()).toEqual([2, 3]);
    }
  });

  it("keeps a marker whose popup is built on open when only the data behind it changed (PERF-09)", () => {
    const map = fakeMap();
    map.sync([pin("a", { popup: () => "<p>old</p>" })]);
    expect(map.sync([pin("a", { popup: () => "<p>new</p>" })])).toEqual({ added: 0, removed: 0 });
    // The kept marker opens the latest popup.
    expect(map.live.get("a")?.point.popup?.()).toBe("<p>new</p>");
    // Gaining or losing a popup still rebuilds it.
    expect(map.sync([pin("a")])).toEqual({ added: 1, removed: 1 });
  });

  it("gives a kept marker the latest point, for its click and hover handlers", () => {
    const map = fakeMap();
    map.sync([pin("c", { kind: "cluster", count: 2, bounds: [1, 2, 3, 4] })]);
    map.sync([pin("c", { kind: "cluster", count: 2, bounds: [5, 6, 7, 8] })]);
    expect(map.live.get("c")?.point.bounds).toEqual([5, 6, 7, 8]);
    expect(map.made()).toBe(1);
  });

  it("keeps a marker per occurrence of a repeated id, as a full rebuild did", () => {
    const map = fakeMap();
    expect(map.sync([pin("a"), pin("a", { position: [19.3, 72.8] })])).toEqual({ added: 2, removed: 0 });
    expect(map.sync([pin("a")])).toEqual({ added: 0, removed: 1 });
    expect(map.onMap()).toEqual([1]);
  });

  it("removes every marker when there are no points", () => {
    const map = fakeMap();
    map.sync([pin("a"), pin("b")]);
    expect(map.sync([])).toEqual({ added: 0, removed: 2 });
    expect(map.live.size).toBe(0);
  });
});

describe("which pins a hovered result lights up (performance audit PERF-10)", () => {
  const points = [
    pin("solo"),
    pin("cluster-1", { kind: "cluster", count: 2, listingIds: ["x", "y"] }),
    pin("project-1", { kind: "project", count: 2, listingIds: ["y", "z"] }),
  ];

  it("finds the same pins the old scan of every point did", () => {
    const index = highlightIndex(points);
    // The old rule: a point whose id is the highlighted id, or whose listings include it.
    const scan = (id: string) => new Set(points.filter((p) => p.id === id || p.listingIds?.includes(id)).map((p) => p.id));
    for (const id of ["solo", "cluster-1", "project-1", "x", "y", "z"]) expect(index.get(id)).toEqual(scan(id));
    expect(index.get("unknown")).toBeUndefined();
  });

  it("finds every marker for a repeated id", () => {
    const map = fakeMap();
    map.sync([pin("a"), pin("b"), pin("a", { position: [19.3, 72.8] })]);
    expect([...markersWithId(map.live, "a")].map((e) => e.marker)).toEqual([1, 3]);
    expect([...markersWithId(map.live, "b")].map((e) => e.marker)).toEqual([2]);
    expect([...markersWithId(map.live, "none")]).toEqual([]);
  });
});
