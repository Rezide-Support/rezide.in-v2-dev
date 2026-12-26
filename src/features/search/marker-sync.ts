import type { MapPoint } from "./leaflet-map";

/** A marker on the map, the point it shows (kept current for its click and hover handlers) and its signature. */
export type MarkerEntry<M> = { marker: M; point: MapPoint; sig: string };

/** The key of the `n`th marker with this id (0 for the first): a repeated id gets a marker per occurrence. */
const markerKey = (id: string, n: number) => (n ? `${id}\u0000${n}` : id);

/** Every marker on the map for the point with this id (normally one). */
export function* markersWithId<M>(live: Map<string, MarkerEntry<M>>, id: string): Generator<MarkerEntry<M>> {
  for (let n = 0, entry = live.get(id); entry; entry = live.get(markerKey(id, ++n))) yield entry;
}

/**
 * Which points light up when a listing (or pin) id is highlighted: the point with that id, and every
 * point grouping that listing. Built once per points list, so a hover is a lookup rather than a scan of
 * every point (performance audit PERF-10).
 */
export function highlightIndex(points: MapPoint[]): Map<string, Set<string>> {
  const index = new Map<string, Set<string>>();
  const add = (key: string, id: string) => {
    let ids = index.get(key);
    if (!ids) index.set(key, (ids = new Set()));
    ids.add(id);
  };
  for (const point of points) {
    add(point.id, point.id);
    for (const listingId of point.listingIds ?? []) add(listingId, point.id);
  }
  return index;
}

/**
 * Everything a marker is built from: its icon, title, tooltip and popup. A change means the marker is
 * rebuilt. A popup built on open (`popup`) counts only as being there: its content is read from the
 * latest point when it opens, so new data needn't rebuild the marker (PERF-09).
 */
export function markerSignature(p: MapPoint): string {
  return JSON.stringify([p.position, p.label, p.title, p.kind ?? "", p.count ?? null, p.popupHtml ?? "", !!p.popup]);
}

/**
 * Brings `live` (the markers on the map) in line with `points`, touching only what changed
 * (performance audit PERF-09): a new point gets a marker, a point that's gone loses its marker, a
 * point whose signature changed gets a new marker, and every other marker stays as it is. A repeated
 * id gets a marker per occurrence, as when every marker was rebuilt. Returns how many were added and removed.
 */
export function syncMarkers<M>(
  live: Map<string, MarkerEntry<M>>,
  points: MapPoint[],
  /** Builds the marker. Its handlers should read `entry.point`, which later updates keep current. */
  create: (entry: MarkerEntry<M>) => M,
  remove: (marker: M) => void,
): { added: number; removed: number } {
  let added = 0, removed = 0;
  const wanted = new Set<string>();
  const occurrences = new Map<string, number>();
  for (const point of points) {
    const n = occurrences.get(point.id) ?? 0;
    occurrences.set(point.id, n + 1);
    const key = markerKey(point.id, n);
    wanted.add(key);
    const sig = markerSignature(point);
    const current = live.get(key);
    if (current && current.sig === sig) {
      // Same marker: its handlers read the latest point (a cluster's bounds, a link).
      current.point = point;
      continue;
    }
    if (current) {
      remove(current.marker);
      removed++;
    }
    const entry: MarkerEntry<M> = { marker: undefined as M, point, sig };
    live.set(key, entry);
    entry.marker = create(entry);
    added++;
  }
  for (const [key, entry] of live) {
    if (wanted.has(key)) continue;
    remove(entry.marker);
    live.delete(key);
    removed++;
  }
  return { added, removed };
}
