"use client";

import L from "leaflet";

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Icon } from "@/components/brand/icon";
import { cn } from "@/lib/utils";
import { MAX_MAP_ZOOM, MIN_MAP_ZOOM, mapFiltersFor, type CityBoundary, type MapBoundary, type MapItem, type MapFilters } from "@/services/map-search";
import type { Intent, LatLng, Property, PropertyCategory } from "@/types/models";
import LeafletMap, { type MapPoint, type MapView } from "./leaflet-map";
import { clusterArea, clusterMembers, distanceMetres, loadH3, mapItemId, needsH3, type ClusterFocus } from "./map-focus";
import { escapeHtml, toMapPoints } from "./map-popup";
import { MIN_STEP_PX, drawnPolygon, type ScreenPoint } from "./map-draw";
export type MapResultsState = { city: string; items: MapItem[]; loading: boolean; error: string | null; capped: boolean };
import { mapStartFor, useMapMarkers } from "./use-map-markers";

type ToolbarControls = { focused: boolean; clearFocus: () => void };
function MapToolbar({ render, ...controls }: ToolbarControls & { render: (controls: ToolbarControls) => ReactNode }) {
  return render(controls);
}

const NO_BOUNDARY: MapBoundary = { kind: "none" };

/** The search center: the city or a tapped spot. */
type SearchCenter = { name: string; position: LatLng };

const CENTER_ICON = () =>
  L.divIcon({ className: "rez-center-marker", html: '<span class="rez-center-halo"><span></span></span>', iconSize: [44, 44], iconAnchor: [22, 22] });

const CIRCLE_STYLE: L.PathOptions = { color: "#2f7fb2", weight: 2.5, opacity: 0.9, dashArray: "7 6", fillColor: "#2f7fb2", fillOpacity: 0.12, interactive: false };
/** The active boundary (city or drawn), as Compass draws it: a dark outline over a faint tint. Even-odd fill, as the service tests it. */
const BOUNDARY_STYLE: L.PathOptions = { color: "#111111", weight: 2.5, opacity: 0.9, fillColor: "#111111", fillOpacity: 0.04, fillRule: "evenodd", interactive: false };
/** A click right after a drawing ends belongs to the drawing, not to the map. */
const DRAW_CLICK_GUARD_MS = 400;
const CONTROL_BUTTON = "pointer-events-auto flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold shadow-rez-md";

/** The properties map, with the behaviour of GeoEstate's map. Loaded on demand (see results-map.tsx). */
export default function MapExplorer({
  city,
  intent,
  category, budgetMin, budgetMax, spatialFilters,
  onViewChange, onResultsChange,
  highlightedId, highlightedProperty, properties, onHover, renderToolbar,
  boundary = NO_BOUNDARY, cityBoundary, boundaryNotice, onBoundaryChange, markersEnabled = true,
}: {
  /** The active area: the city's boundary, a drawn shape, or none. The search itself is limited by the caller's `spatialFilters`. */
  boundary?: MapBoundary;
  /** The city's boundary once loaded, to draw it (and to offer it again after clearing). */
  cityBoundary?: CityBoundary;
  /** About the city boundary: loading, or why it isn't shown. */
  boundaryNotice?: string | null;
  /** Without it there is no "Draw on map" or boundary control (the map behaves as before). */
  onBoundaryChange?: (boundary: MapBoundary) => void;
  /** False while the area is still being worked out, so the map doesn't load markers it would replace. */
  markersEnabled?: boolean;
  onResultsChange?: (results: MapResultsState) => void;
  highlightedId?: string | null;
  highlightedProperty?: Property;
  properties?: Property[];
  onHover?: (id: string | null) => void;
  renderToolbar?: (controls: ToolbarControls) => ReactNode;
  city: string;
  intent: Intent;
  category: PropertyCategory;
  budgetMin?: number;
  budgetMax?: number;
  spatialFilters?: MapFilters;
  /** The part of the map being searched: the view, or the square around a focused cluster. */
  onViewChange?: (view: MapView) => void;
}) {
  const start = useMemo(() => mapStartFor(city), [city]);
  const context = useMemo(() => ({ city, intent, category, properties }), [city, intent, category, properties]);
  const filters = useMemo(() => spatialFilters ?? mapFiltersFor({ category, intent, budgetMin, budgetMax }), [category, intent, budgetMin, budgetMax, spatialFilters]);
  const markers = useMapMarkers(markersEnabled, filters);
  const { onViewChange: setMarkerView, items } = markers;
  const onViewChangeRef = useRef(onViewChange);
  useEffect(() => {
    onViewChangeRef.current = onViewChange;
  });
  const searchView = useCallback(
    (view: MapView) => {
      setMarkerView(view);
      onViewChangeRef.current?.(view);
    },
    [setMarkerView],
  );

  const [map, setMap] = useState<L.Map | null>(null);
  const [center, setCenter] = useState<SearchCenter>({ name: city, position: start.center });
  const [zoom, setZoom] = useState(start.zoom);
  const [focus, setFocus] = useState<ClusterFocus | null>(null);
  // "Draw on map": whether the draw layer is up, the trace so far (screen px) and a hint for a failed trace.
  const [drawing, setDrawing] = useState(false);
  const [trace, setTrace] = useState<ScreenPoint[]>([]);
  const [drawHint, setDrawHint] = useState<string | null>(null);
  const tracing = useRef<ScreenPoint[] | null>(null);
  const drawEndedAt = useRef(0);
  // A focused cluster scopes membership, while requests still follow the visible map bounds.
  const focusBbox = useRef<MapView["bbox"] | null>(null);
  const focusId = useRef<string | undefined>(undefined);
  const focusRef = useRef<ClusterFocus | null>(null);

  const reportView = useCallback(
    (view: MapView) => {
      setZoom(view.zoom);
      const focused = focusRef.current;
      const [west, south, east, north] = view.bbox;
      if (focused && (focused.center[1] < west || focused.center[1] > east || focused.center[0] < south || focused.center[0] > north)) {
        focusRef.current = null;
        focusBbox.current = null;
        focusId.current = undefined;
        setFocus(null);
      }
      searchView({ ...view, focus: focusId.current });
    },
    [searchView],
  );

  const clearFocus = useCallback(() => {
    if (!focusRef.current) return;
    focusRef.current = null;
    focusBbox.current = null;
    focusId.current = undefined;
    setFocus(null);
    if (map) {
      const b = map.getBounds();
      searchView({ bbox: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], zoom: Math.round(map.getZoom()) });
    }
  }, [map, searchView]);

  const previousFilters = useRef(filters);
  useEffect(() => {
    // Recreating Leaflet on browser Back should preserve the selected cluster.
    if (previousFilters.current === filters) return;
    previousFilters.current = filters;
    clearFocus();
  }, [filters, clearFocus]);

  const visible = useMemo(() => (focus && !focus.exact ? clusterMembers(items, focus, focus) : items), [items, focus]);
  const points = useMemo(() => toMapPoints(visible, context, zoom >= MAX_MAP_ZOOM), [visible, context, zoom]);
  // Spatial clusters omit their members. Reveal the hovered result at its known
  // coordinates without zooming or changing the search bounds.
  const displayPoints = useMemo(() => {
    const property = highlightedProperty;
    if (!property || points.some(point => point.id === property.id || point.id === property.listingCode || point.listingIds?.includes(property.id) || !!property.listingCode && point.listingIds?.includes(property.listingCode))) return points;
    const [lat, lng] = property.coords;
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return points;
    return [...points, ...toMapPoints([{
      type: "listing", listingId: property.id, title: property.title,
      price: property.price, lat, lng, locality: property.locality, city: property.city,
    }], context, false)];
  }, [points, highlightedProperty, context]);

  const focusCluster = useCallback(
    (point: MapPoint, h3?: Awaited<ReturnType<typeof loadH3>>) => {
      if (!map) return;
      const area = clusterArea(point.clusterId, point.position, map.getZoom(), point.bounds, h3);
      const square = L.latLng(area.center).toBounds(area.radius * 2);
      const others = items.filter((i: MapItem) => i.type !== "cluster");
      const next: ClusterFocus = { ...area, count: point.count ?? 0, separate: area.exact ? new Set() : new Set(clusterMembers(others, area).map(mapItemId)) };
      focusRef.current = next;
      focusBbox.current = [square.getWest(), square.getSouth(), square.getEast(), square.getNorth()];
      focusId.current = area.exact ? point.clusterId : undefined;
      setFocus(next);
      map.closePopup();
      const fitZoom = map.getBoundsZoom(square, false, L.point(56, 56));
      const targetZoom = Math.min(MAX_MAP_ZOOM, Math.max(map.getZoom() + 1, fitZoom, point.expansionZoom ?? 0));
      searchView({ bbox: focusBbox.current, zoom: targetZoom, focus: focusId.current });
      map.setView(area.center, targetZoom, { animate: true });
    },
    [map, items, searchView],
  );

  // A tap that waits for the H3 library counts only while nothing else has happened on the map.
  const lastAction = useRef(0);
  useEffect(() => {
    if (!map) return;
    const act = () => {
      lastAction.current++;
    };
    map.on("movestart click", act);
    return () => {
      act();
      map.off("movestart click", act);
    };
  }, [map, filters]);

  const onPointClick = (point: MapPoint) => {
    if (!map) return;
    const action = ++lastAction.current;
    // At the deepest zoom a cluster can't split further, so its popup shows instead.
    if (point.kind === "cluster" && point.expansionZoom !== null && map.getZoom() < MAX_MAP_ZOOM) {
      if (needsH3(point.clusterId, point.bounds)) {
        map.closePopup();
        // Without the library (it failed to load), the area is approximate.
        void loadH3().catch(() => undefined).then((h3) => {
          if (lastAction.current === action) focusCluster(point, h3);
        });
      } else focusCluster(point);
    }
    if (point.kind === "project" && point.expansionZoom !== null) map.setView(point.position, Math.min(MAX_MAP_ZOOM, map.getZoom() + 2), { animate: true });
  };

  useEffect(() => {
    onResultsChange?.({ city, items: visible, loading: markers.isFetching, error: markers.isError ? markers.status : null, capped: markers.capped });
  }, [city, visible, markers.isFetching, markers.isError, markers.status, markers.capped, onResultsChange]);

  const moveCenter = useCallback(
    (next: SearchCenter) => {
      focusRef.current = null;
      focusBbox.current = null;
    focusId.current = undefined;
      setFocus(null);
      setCenter(next);
      map?.setView(next.position, map.getZoom());
    },
    [map],
  );

  // Tapping outside the circle restores the normal search, and tapping inside does nothing. With no circle, a tap moves the search pin.
  const onBackgroundClick = (position: LatLng) => {
    if (drawing || Date.now() - drawEndedAt.current < DRAW_CLICK_GUARD_MS) return;
    const current = focusRef.current;
    if (current) {
      if (distanceMetres(current.center, position) > current.radius) clearFocus();
      return;
    }
    moveCenter({ name: "You", position });
  };

  // The search pin.
  useEffect(() => {
    if (!map) return;
    const [lat, lng] = center.position;
    const marker = L.marker(center.position, { icon: CENTER_ICON(), zIndexOffset: 1000, title: "Search center" })
      .bindTooltip(escapeHtml(center.name), { permanent: true, direction: "top", offset: [0, -20], className: "rez-center-tooltip" })
      .bindPopup(`<strong>Search center</strong><p>${escapeHtml(center.name)}</p><small>${lat.toFixed(5)}, ${lng.toFixed(5)}</small>`)
      .addTo(map);
    return () => {
      marker.remove();
    };
  }, [map, center]);

  // The highlighted circle.
  useEffect(() => {
    if (!map || !focus) return;
    const circle = L.circle(focus.center, { radius: focus.radius, ...CIRCLE_STYLE }).addTo(map);
    return () => {
      circle.remove();
    };
  }, [map, focus]);

  // The active boundary on the map: the city's outline, or the drawn shape.
  useEffect(() => {
    if (!map) return;
    const layer =
      boundary.kind === "polygon"
        ? L.polygon(boundary.points, BOUNDARY_STYLE)
        : boundary.kind === "city" && cityBoundary
          ? L.geoJSON((cityBoundary.displayGeometry ?? cityBoundary.geometry) as Parameters<typeof L.geoJSON>[0], { style: () => BOUNDARY_STYLE, interactive: false })
          : null;
    layer?.addTo(map);
    return () => {
      layer?.remove();
    };
  }, [map, boundary, cityBoundary]);

  /* ---------- Draw on map ---------- */
  // While drawing, a transparent layer over the map takes the pointer: the map can't pan or zoom,
  // pins can't be tapped, and the trace is collected in screen pixels, then turned into lat/lng.

  const startDrawing = () => {
    map?.closePopup();
    setDrawHint(null);
    setDrawing(true);
  };
  const stopDrawing = useCallback(() => {
    tracing.current = null;
    setTrace([]);
    setDrawHint(null);
    setDrawing(false);
  }, []);
  useEffect(() => {
    if (!drawing) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") stopDrawing();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawing, stopDrawing]);

  const tracePoint = (event: ReactPointerEvent<HTMLDivElement>): ScreenPoint => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const onTraceStart = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = tracePoint(event);
    tracing.current = [point];
    setTrace([point]);
    setDrawHint(null);
  };
  const onTraceMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const points = tracing.current;
    if (!points) return;
    const point = tracePoint(event);
    const last = points[points.length - 1];
    if (Math.hypot(point.x - last.x, point.y - last.y) < MIN_STEP_PX) return;
    points.push(point);
    setTrace([...points]);
  };
  const onTraceEnd = () => {
    const points = tracing.current;
    tracing.current = null;
    setTrace([]);
    if (!points || !map) return;
    const ring = drawnPolygon(points);
    if (!ring) {
      setDrawHint("That area is too small. Press and drag to outline the area you want.");
      return;
    }
    const latLngs = ring.map(({ x, y }): LatLng => {
      const position = map.containerPointToLatLng(L.point(x, y)).wrap();
      return [Math.max(-90, Math.min(90, position.lat)), position.lng];
    });
    drawEndedAt.current = Date.now();
    setDrawing(false);
    onBoundaryChange?.({ kind: "polygon", points: latLngs });
  };
  const onTraceCancel = () => {
    tracing.current = null;
    setTrace([]);
  };

  const showCityBoundary = () => {
    if (!cityBoundary) return;
    onBoundaryChange?.({ kind: "city" });
    const [west, south, east, north] = cityBoundary.bbox;
    map?.fitBounds([[south, west], [north, east]], { padding: [40, 40] });
  };
  const boundaryActive = boundary.kind === "polygon" || (boundary.kind === "city" && !!cityBoundary);
  const cityName = cityBoundary?.city ?? city;

  const message = drawing
    ? drawHint ?? "Press and drag to outline an area, then release to see the listings inside. Esc cancels."
    : !markers.isFetching && !markers.isError && focus && visible.length === 0
      ? "No properties in this area. Tap outside the circle to go back."
      : !markers.isFetching && !markers.isError && boundaryActive && markers.items.length === 0 && markers.status
        ? boundary.kind === "polygon"
          ? "No properties inside the drawn area. Draw another area or clear it."
          : `No properties inside ${cityName} in this part of the map.`
        : markers.status ?? boundaryNotice ?? null;

  return (
    <div role="region" aria-label="Property map" className="absolute inset-0 flex flex-col bg-white">
      {/* A size container: the map controls place themselves by the map's own width (it shares the screen with the list). */}
      <div className="@container relative min-h-0 flex-1">
        <LeafletMap
          points={displayPoints}
          highlightedId={highlightedId}
          onHover={onHover}
          initialView={start}
          viewportCity={city}
          minZoom={MIN_MAP_ZOOM}
          fit={false}
          onViewChange={reportView}
          onMapReady={setMap}
          onPointClick={onPointClick}
          onBackgroundClick={onBackgroundClick}
          className="rez-map absolute inset-0 z-0"
        />

        {drawing && (
          <div
            role="application"
            aria-label="Draw an area on the map. Press and drag to outline it; Escape cancels."
            className="absolute inset-0 z-[450] cursor-crosshair touch-none select-none"
            onPointerDown={onTraceStart}
            onPointerMove={onTraceMove}
            onPointerUp={onTraceEnd}
            onPointerCancel={onTraceCancel}
            onContextMenu={(event) => event.preventDefault()}
          >
            {trace.length > 1 && (
              <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full">
                <polyline
                  points={trace.map(({ x, y }) => `${x},${y}`).join(" ")}
                  fill="#11111112"
                  fillRule="evenodd"
                  stroke="#111111"
                  strokeWidth={2.5}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </svg>
            )}
          </div>
        )}

        {renderToolbar && <MapToolbar render={renderToolbar} focused={!!focus} clearFocus={clearFocus} />}

        {/*
          Map controls, kept out of the way of the properties:
          - "Draw on map" sits top right: in the search bar's row when the map is wide enough for both
            (wider still while "Exit area" is in that row), otherwise just below the bar, icon-only on phones.
            It sits under the search suggestions (z 490 < 500), so it never covers them.
          - "Clear map boundary" (or "Only <city>" once cleared) sits bottom centre, as on Compass, clear of
            the zoom buttons; the status message moves up above it.
        */}
        {onBoundaryChange && (
          <div
            className={cn(
              "pointer-events-none absolute right-4 z-[490] flex top-[72px] @min-[640px]:top-[80px]",
              focus ? "@min-[1140px]:top-4" : "@min-[1010px]:top-4",
            )}
          >
            {drawing ? (
              <button type="button" onClick={stopDrawing} className={cn(CONTROL_BUTTON, focus ? "@min-[1140px]:h-[52px]" : "@min-[1010px]:h-[52px]", "bg-black text-white hover:bg-[#222]")}>
                <Icon name="x" size={16} />
                Cancel
                <span className="max-sm:sr-only">drawing</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={startDrawing}
                aria-label={boundary.kind === "polygon" ? "Redraw area" : "Draw on map"}
                className={cn(CONTROL_BUTTON, focus ? "@min-[1140px]:h-[52px]" : "@min-[1010px]:h-[52px]", "bg-white hover:bg-rez-cloud max-sm:size-11 max-sm:justify-center max-sm:px-0")}
              >
                <Icon name="pencil" size={16} />
                <span className="max-sm:sr-only">{boundary.kind === "polygon" ? "Redraw area" : "Draw on map"}</span>
              </button>
            )}
          </div>
        )}

        {onBoundaryChange && !drawing && (boundaryActive || cityBoundary) && (
          <div className="pointer-events-none absolute inset-x-0 bottom-4 z-[490] flex justify-center px-14">
            {boundaryActive ? (
              <button type="button" onClick={() => onBoundaryChange({ kind: "none" })} className={cn(CONTROL_BUTTON, "bg-white hover:bg-rez-cloud")}>
                <Icon name="x" size={16} />
                Clear map boundary
              </button>
            ) : (
              <button type="button" onClick={showCityBoundary} className={cn(CONTROL_BUTTON, "bg-white hover:bg-rez-cloud")}>
                <Icon name="map-pin" size={16} />
                Only {cityName}
              </button>
            )}
          </div>
        )}

        {message && (
          <div
            role="status"
            aria-live="polite"
            className={cn(
              "absolute left-1/2 z-[500] max-w-[calc(100%-100px)] -translate-x-1/2 rounded-lg border border-[#dee7d5] bg-[#fffffff5] px-[18px] py-[11px] text-center text-xs text-[#5c7051] shadow-[0_4px_18px_#203e2426]",
              // Above the bottom-centre boundary button when it shows.
              onBoundaryChange && !drawing && (boundaryActive || cityBoundary) ? "bottom-[72px]" : "bottom-[22px]",
            )}
          >
            {message}
            {markers.isError && (
              <button type="button" onClick={markers.retry} className="ml-1.5 text-[#2e6746] underline">
                Try again
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-rez-smoke bg-white px-4 py-2 text-[11px] text-rez-graphite">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1.5">
            <i aria-hidden className="size-2.5 rounded-full bg-[#3677d0]" />
            Search center
          </span>
          <span className="flex items-center gap-1.5">
            <i aria-hidden className="size-2.5 rounded-full bg-[#326448]" />
            Property pin
          </span>
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">© OpenStreetMap contributors</a>
        </div>
        <span>
          {drawing
            ? "Drag to outline an area · Esc to cancel"
            : boundary.kind === "polygon"
              ? "Showing listings inside the drawn area"
              : boundary.kind === "city" && cityBoundary
                ? `Showing listings inside ${cityName}`
                : null}
          {!drawing && boundaryActive && " · "}
          {!drawing && (focus ? "Tap outside the circle to show all clusters" : "Tap the map to move the search pin")} · Zoom {zoom}
        </span>
      </div>
    </div>
  );
}
