"use client";

import { useEffect, useMemo, useState } from "react";
import { GoogleMap, InfoWindowF, MarkerF, useLoadScript } from "@react-google-maps/api";
import type { LocalityLandmark } from "@/lib/listing-locality";

const ZOOM = 14;
const MAP_STYLE = { width: "100%", height: "300px" };
const MAP_OPTIONS = { clickableIcons: false, disableDefaultUI: false };

/**
 * The listing page's landmark map. One map is kept while the landmarks change (another category, or
 * its pins arriving): Google bills each new map, and a new one goes blank while it loads (performance
 * audit PERF-58). `loading`: the landmarks are on their way, so the map stays where it is until then.
 */
export function LocalityMap({ apiKey, coords, landmarks, loading }: { apiKey: string; coords: [number, number]; landmarks: LocalityLandmark[]; loading: boolean }) {
  const { isLoaded, loadError } = useLoadScript({ id: "rezide-google-maps", googleMapsApiKey: apiKey });
  const center = useMemo(() => ({ lat: coords[0], lng: coords[1] }), [coords]);
  const [selectedMarker, setSelectedMarker] = useState<LocalityLandmark | null>(null);
  // Other landmarks: the open pin's details close.
  const [shownLandmarks, setShownLandmarks] = useState(landmarks);
  if (shownLandmarks !== landmarks) {
    setShownLandmarks(landmarks);
    setSelectedMarker(null);
  }
  const [map, setMap] = useState<google.maps.Map | null>(null);
  // Shows all the landmarks, or the property's surroundings when there are none.
  useEffect(() => {
    if (!map || loading) return;
    if (!landmarks.length) {
      map.setCenter(center);
      map.setZoom(ZOOM);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    landmarks.forEach(item => bounds.extend({ lat: item.latitude, lng: item.longitude }));
    map.fitBounds(bounds);
  }, [map, landmarks, loading, center]);
  if (loadError) return <div role="alert" className="grid h-[300px] place-items-center rounded-lg bg-gray-100 p-5 text-center text-sm">Google Maps could not load. Please check the Maps configuration and reload.</div>;
  if (!isLoaded) return <div role="status" className="grid h-[300px] place-items-center rounded-lg bg-gray-100 text-sm">Loading map…</div>;
  return <div className="h-[300px] overflow-hidden rounded-lg"><GoogleMap mapContainerStyle={MAP_STYLE} center={center} zoom={ZOOM} options={MAP_OPTIONS} onLoad={setMap} onUnmount={() => setMap(null)}>
    {landmarks.map(item => <MarkerF key={item._id} position={{ lat: item.latitude, lng: item.longitude }} title={item.placeName} icon={{ url: "/images/locality-landmark-pin.svg", scaledSize: new google.maps.Size(28, 44), anchor: new google.maps.Point(14, 42) }} onClick={() => setSelectedMarker(item)} />)}
    {selectedMarker && <InfoWindowF position={{ lat: selectedMarker.latitude, lng: selectedMarker.longitude }} onCloseClick={() => setSelectedMarker(null)}><div><strong>{selectedMarker.placeName}</strong><p>Distance: {selectedMarker.distance.toFixed(2)} km</p></div></InfoWindowF>}
  </GoogleMap></div>;
}
