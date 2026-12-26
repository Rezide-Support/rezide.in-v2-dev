"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { useRouter } from "next/navigation";
import { escapeHtml } from "@/lib/html";
import { useEffect, useMemo, useRef } from "react";
import type { LatLng } from "@/types/models";
import { highlightIndex, markersWithId, syncMarkers, type MarkerEntry } from "./marker-sync";

/**
 * A marker. Without a `kind` it's a price label; with one it's a GeoEstate-style pin
 * whose `label` shows on hover. "cluster" and "project" are groups showing `count`,
 * and clicking one zooms in on it.
 */
export type MapPoint = {
  id: string;
  /** Listing IDs represented by this pin, including grouped listings. */
  listingIds?: string[];
  position: LatLng;
  label: string;
  title: string;
  href?: string;
  kind?: "listing" | "cluster" | "project";
  /** Listings behind a cluster or project pin. */
  count?: number;
  /** The service's id for a cluster pin. */
  clusterId?: string;
  bounds?: [number, number, number, number];
  expansionZoom?: number | null;
  /** A popup on click, as HTML. Whoever builds it must escape what it shows. */
  popupHtml?: string;
  /**
   * The same, built only when the popup opens: the map shows hundreds of pins and opens a few
   * (performance audit PERF-09). Takes precedence over `popupHtml`.
   */
  popup?: () => string;
};

/** The part of the map in view: [west, south, east, north], and the whole zoom level. */
export type MapView = { bbox: [number, number, number, number]; zoom: number; focus?: string };


/** Wait for the map to settle (a zoom fires zoomend and moveend; wheel zooms fire several) before reporting the view. */
const SETTLE_MS = 400;
/** Clicking a group zooms in this many levels; the next view change loads what's inside. */
const GROUP_ZOOM_STEP = 2;
const MAX_ZOOM = 18;

const HOUSE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 10 9-7 9 7v11h-6v-7H9v7H3Z"/></svg>';
const BUILDING_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 21V5.5L14 3v18M14 8h6v13M7 8h3M7 12h3M7 16h3M17 12h1M17 16h1M2 21h20"/></svg>';

/**
 * Markers with a `kind` use GeoEstate's pins (styles in globals.css): a green house pin per
 * listing, a blue count circle per cluster, a green building pin with a count badge per project.
 * Markers without one keep the price label (the listing page's map).
 */
function markerIcon(p: MapPoint): L.DivIcon {
  if (p.kind) {
    const count = escapeHtml(p.count === undefined ? "" : String(p.count));
    const html =
      p.kind === "project"
        ? `<span class="rez-project-pin"><span>${BUILDING_ICON}</span><b>${count}</b></span>`
        : p.kind === "cluster"
          ? `<span class="rez-pin rez-pin--cluster"><span>${count}</span></span>`
          : `<span class="rez-pin"><span>${HOUSE_ICON}</span></span>`;
    return L.divIcon({ className: "rez-pin-marker", html, iconSize: [36, 44], iconAnchor: [18, 44] });
  }
  return L.divIcon({
    className: "",
    iconSize: [0, 0],
    html: `<span data-marker="${escapeHtml(p.id)}" style="transform:translate(-50%,-100%);display:inline-block;white-space:nowrap;padding:7px 11px;border-radius:999px;background:#000;color:#E0E0E0;font:600 12px/1 var(--font-montserrat),sans-serif;box-shadow:0 4px 12px rgba(2,17,12,.25);cursor:pointer">${escapeHtml(p.label)}</span>`,
  });
}

/** Lights a marker up for the highlighted result (gold, in front, label shown), or back to normal. */
function light(marker: L.Marker, on: boolean) {
  const element = marker.getElement();
  element?.classList.toggle("is-active", on);
  marker.setZIndexOffset(on ? 1000 : 0);
  if (on) marker.openTooltip();
  else marker.closeTooltip();
  const node = element?.querySelector<HTMLElement>("[data-marker]");
  if (!node) return;
  node.style.background = on ? "#A3835F" : "#000";
  node.style.color = on ? "#000" : "#E0E0E0";
}

/** Leaflet map with price-label markers. Loaded on demand (see results-map.tsx). */
export default function LeafletMap({
  points,
  highlightedId,
  onSelect,
  onHover,
  onViewChange,
  initialView,
  viewportCity,
  minZoom,
  fit = true,
  onMapReady,
  onPointClick,
  onBackgroundClick,
  className,
}: {
  points: MapPoint[];
  highlightedId?: string | null;
  onSelect?: (point: MapPoint) => void;
  /** Pin hovered or focused (id), or left (null): lets the results list highlight the matching card. */
  onHover?: (id: string | null) => void;
  /** Reported once the map is ready and after each pan or zoom settles (markers that follow the view). */
  onViewChange?: (view: MapView) => void;
  /** Where the map starts, instead of fitting the first points. */
  initialView?: { center: LatLng; zoom: number };
  viewportCity: string;
  /** Farthest the map may zoom out (Leaflet's minZoom); unset allows the whole world. Read once, when the map is created. */
  minZoom?: number;
  /** Fit the map to the points whenever they change (off for markers that follow the view). */
  fit?: boolean;
  /** The map, once it exists, for callers that draw on it or move it. */
  onMapReady?: (map: L.Map | null) => void;
  /** Replaces what a pin click does (zoom into a group, or `onSelect`). A `popupHtml` still opens. */
  onPointClick?: (point: MapPoint) => void;
  /** A click on the map itself, not on a pin, popup or control. */
  onBackgroundClick?: (position: LatLng) => void;
  className?: string;
}) {
  const router = useRouter();
  const routerRef = useRef(router);
  useEffect(() => { routerRef.current = router; }, [router]);
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const markers = useRef(new Map<string, MarkerEntry<L.Marker>>());
  /** The markers lit for the highlighted result. */
  const lit = useRef(new Set<MarkerEntry<L.Marker>>());
  const onSelectRef = useRef(onSelect);
  const onHoverRef = useRef(onHover);
  const onViewChangeRef = useRef(onViewChange);
  const initialViewRef = useRef(initialView);
  const viewportCityRef = useRef(viewportCity);
  const minZoomRef = useRef(minZoom);
  const onMapReadyRef = useRef(onMapReady);
  const onPointClickRef = useRef(onPointClick);
  const onBackgroundClickRef = useRef(onBackgroundClick);
  useEffect(() => {
    onSelectRef.current = onSelect;
    onHoverRef.current = onHover;
    onViewChangeRef.current = onViewChange;
    onMapReadyRef.current = onMapReady;
    onPointClickRef.current = onPointClick;
    onBackgroundClickRef.current = onBackgroundClick;
  }, [onSelect, onHover, onViewChange, onMapReady, onPointClick, onBackgroundClick]);

  useEffect(() => {
    if (!el.current || map.current) return;
    const live = markers.current;
    const m = L.map(el.current, { scrollWheelZoom: true, zoomControl: false, attributionControl: !el.current.classList.contains("rez-map"), maxZoom: MAX_ZOOM, ...(minZoomRef.current === undefined ? {} : { minZoom: minZoomRef.current }) });
    L.control.zoom({ position: "bottomright" }).addTo(m);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(m);
    // Delegate only ordinary same-origin link activations; modified clicks keep browser behavior.
    const navigatePopup = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>(".leaflet-popup a[href]") : null;
      if (!anchor || anchor.hasAttribute("download") || (anchor.target && anchor.target !== "_self")) return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin !== window.location.origin || !["http:", "https:"].includes(url.protocol)) return;
      event.preventDefault();
      routerRef.current.push(`${url.pathname}${url.search}${url.hash}`);
    };
    m.getContainer().addEventListener("click", navigatePopup);
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    const pathname = window.location.pathname;
    const city = viewportCityRef.current;
    const saved = window.history.state?.rezideMapViewport;
    const start = saved?.pathname === pathname && saved.city === city
      ? saved.view as typeof initialView
      : initialViewRef.current;
    if (start) m.setView(start.center, start.zoom);

    let timer: ReturnType<typeof setTimeout> | undefined;
    const report = () => {
      // Activity recreates the Leaflet instance on return, but preserves this ref.
      const center = m.getCenter();
      initialViewRef.current = { center: [center.lat, center.lng], zoom: m.getZoom() };
      if (window.location.pathname === pathname) {
        window.history.replaceState({
          ...window.history.state,
          rezideMapViewport: { pathname, city, view: initialViewRef.current },
        }, "");
      }
      clearTimeout(timer);
      timer = setTimeout(() => {
        const b = m.getBounds();
        onViewChangeRef.current?.({ bbox: [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()], zoom: Math.round(m.getZoom()) });
      }, SETTLE_MS);
    };
    m.on("moveend", report);
    if (start) report();
    m.on("click", (event: L.LeafletMouseEvent) => {
      const point = event.latlng.wrap();
      if (Math.abs(point.lat) <= 90) {
        m.closePopup();
        onBackgroundClickRef.current?.([point.lat, point.lng]);
      }
    });
    // Fullscreen and layout changes resize the map without a window resize.
    const observer = new ResizeObserver(() => m.invalidateSize({ pan: false }));
    observer.observe(el.current);
    onMapReadyRef.current?.(m);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
      onMapReadyRef.current?.(null);
      m.off("moveend", report);
      m.getContainer().removeEventListener("click", navigatePopup);
      m.remove();
      map.current = null;
      // Their map is gone: a new map starts with none.
      live.clear();
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    const group = layer.current;
    if (!m || !group) return;
    // Only the markers that changed are added or removed; the rest stay on the map as they are
    // (performance audit PERF-09: every marker used to be rebuilt on each change, even a hover).
    const { added, removed } = syncMarkers(markers.current, points, (entry) => {
      const p = entry.point;
      const marker = L.marker(p.position, {
        title: p.title,
        alt: p.title,
        keyboard: true,
        riseOnHover: true,
        icon: markerIcon(p),
      });
      // GeoEstate shows the price (or "N listings · tap to zoom") above the pin on hover.
      if (p.kind) marker.bindTooltip(escapeHtml(p.label), { direction: "top", offset: [0, -40] });
      // Built from the latest point each time it opens, so a kept marker shows current data.
      if (p.popup || p.popupHtml) marker.bindPopup(() => entry.point.popup?.() ?? entry.point.popupHtml ?? "", { className: "rez-map-popup", closeButton: false, minWidth: 240, maxWidth: 290, offset: [0, -40] });
      // The handlers read entry.point: a marker kept across updates acts on its latest point.
      marker.on("click", () => {
        const point = entry.point;
        if (onPointClickRef.current) onPointClickRef.current(point);
        else if (point.kind === "cluster" || point.kind === "project") m.setView(point.position, Math.min(m.getZoom() + GROUP_ZOOM_STEP, MAX_ZOOM));
        else onSelectRef.current?.(point);
      });
      marker.on("mouseover", () => onHoverRef.current?.(entry.point.id));
      marker.on("mouseout", () => onHoverRef.current?.(null));
      marker.addTo(group);
      // Keyboard users get the same card highlight as mouse users.
      const node = marker.getElement();
      // Leaflet maps Enter to click; Space needs its own button-style activation.
      node?.addEventListener("keydown", event => {
        if (event.key !== " ") return;
        event.preventDefault();
        if (!event.repeat) marker.fire("click");
      });
      node?.addEventListener("focus", () => onHoverRef.current?.(entry.point.id));
      node?.addEventListener("blur", () => onHoverRef.current?.(null));
      return marker;
    }, (marker) => group.removeLayer(marker));
    if (fit) {
      if (points.length) {
        m.fitBounds(L.latLngBounds(points.map((p) => p.position)), { padding: [60, 60], maxZoom: 14 });
      } else {
        m.setView([20.59, 78.96], 4);
      }
    }
    // Re-measured only when markers came or went (layout changes are the ResizeObserver's job).
    if (!added && !removed) return;
    const t = setTimeout(() => m.invalidateSize(), 50);
    return () => clearTimeout(t);
  }, [points, fit]);

  // Which pins a highlighted id lights up, worked out once per points list (PERF-10).
  const highlights = useMemo(() => highlightIndex(points), [points]);
  useEffect(() => {
    // Only the pins that go off or come on are touched, not every pin on the map (performance
    // audit PERF-10). New markers start unlit, and markers kept across updates keep their state.
    const next = new Set<MarkerEntry<L.Marker>>();
    for (const id of highlightedId ? highlights.get(highlightedId) ?? [] : []) {
      for (const entry of markersWithId(markers.current, id)) next.add(entry);
    }
    for (const entry of lit.current) if (!next.has(entry)) light(entry.marker, false);
    for (const entry of next) light(entry.marker, true);
    lit.current = next;
  }, [highlightedId, highlights]);

  return <div ref={el} className={`[&_.rez-map-popup-list:has(article+article)]:pr-2 [&_.rez-map-popup-item_a]:bg-white! [&_.rez-map-popup-item_a]:border [&_.rez-map-popup-item_a]:border-rez-smoke [&_.rez-map-popup-item_a]:text-[#111]! ${className ?? ""}`} role="region" aria-label="Map of results" />;
}
