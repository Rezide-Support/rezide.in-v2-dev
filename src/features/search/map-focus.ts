import type { MapItem } from "@/services/map-search";
import type { LatLng } from "@/types/models";

/* The highlighted circle around a tapped cluster, as in GeoEstate's map. No Leaflet here, so it can be tested. */

export type ClusterArea = {
  center: LatLng;
  /** Metres. */
  radius: number;
  /** The service sent the cluster's bounds, and can search by its id. */
  exact?: boolean;
  /** Whether a spot is in an H3 cluster's cell: membership is exact. Other ids carry no geometry, so those have none. */
  contains?: (spot: { lat: number; lng: number }) => boolean;
};

export type ClusterFocus = ClusterArea & {
  /** How many listings the cluster stands for. */
  count: number;
  /** Pins already beside the cluster when it was tapped: they belong to the area, not to the cluster. */
  separate: Set<string>;
};

type Bounds = [number, number, number, number];
type H3 = typeof import("h3-js");

const knownBounds = (bounds: Bounds | undefined) => (bounds?.every(Number.isFinite) ? bounds : undefined);
const h3Cell = (clusterId: string | undefined) => /^H3_([0-9a-f]{15})$/i.exec(clusterId ?? "")?.[1];

/** Whether a cluster's area can only be worked out from its H3 id. The service normally sends the bounds instead. */
export const needsH3 = (clusterId: string | undefined, bounds?: Bounds) => !knownBounds(bounds) && !!h3Cell(clusterId);

/** The H3 library (68 KB) for `clusterArea`, loaded only for a cluster that `needsH3` (performance audit PERF-70). */
export const loadH3 = (): Promise<H3> => import("h3-js");

const EARTH_RADIUS_M = 6_371_000;

export function distanceMetres([lat1, lng1]: LatLng, [lat2, lng2]: LatLng): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLng = (lng2 - lng1) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
  return EARTH_RADIUS_M * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** An item's id, the same across responses, for telling which pins were already separate. */
export function mapItemId(item: MapItem): string {
  const id = item.type === "cluster" ? item.clusterId : item.type === "project" ? item.projectId : item.listingId;
  return `${item.type}:${id ?? `${item.lat}:${item.lng}`}`;
}

/**
 * The area a cluster covers. An H3 cluster is a whole cell, so it's the circle enclosing that
 * hexagon (given the library); otherwise about 1.5× the 64 px grouping radius at the tapped zoom.
 */
export function clusterArea(clusterId: string | undefined, [lat, lng]: LatLng, zoom: number, bounds?: Bounds, h3?: H3): ClusterArea {
  const known = knownBounds(bounds);
  if (known) {
    const [west, south, east, north] = known;
    const center: LatLng = [(south + north) / 2, (west + east) / 2];
    return { center, radius: Math.max(150, distanceMetres(center, [south, west]), distanceMetres(center, [north, east])) * 1.15, exact: true };
  }
  const cell = h3Cell(clusterId);
  if (h3 && cell && h3.isValidCell(cell)) {
    const center = h3.cellToLatLng(cell) as LatLng;
    const radius = Math.max(...h3.cellToBoundary(cell).map((vertex) => distanceMetres(center, vertex as LatLng)));
    const resolution = h3.getResolution(cell);
    return { center, radius, contains: (spot) => h3.latLngToCell(spot.lat, spot.lng, resolution) === cell };
  }
  const metresPerPixel = (40_075_016.686 * Math.cos((lat * Math.PI) / 180)) / (256 * 2 ** zoom);
  return { center: [lat, lng], radius: metresPerPixel * 96 };
}

/** The items inside a focused cluster's area. */
export function clusterMembers<T extends MapItem>(items: T[], area: ClusterArea, focus?: Pick<ClusterFocus, "count" | "separate">): T[] {
  const located = items.filter((i) => !focus?.separate.has(mapItemId(i)));
  if (area.contains) return located.filter(area.contains);
  // Without a cell, take the nearest markers in the circle until they add up to the cluster's count.
  let remaining = focus?.count ?? Infinity;
  return located
    .map((item) => ({ item, distance: distanceMetres(area.center, [item.lat, item.lng]) }))
    .filter(({ distance }) => distance <= area.radius)
    .sort((a, b) => a.distance - b.distance)
    .filter(({ item }) => {
      const count = item.type === "listing" ? 1 : item.count;
      if (count > remaining) return false;
      remaining -= count;
      return true;
    })
    .map(({ item }) => item);
}
