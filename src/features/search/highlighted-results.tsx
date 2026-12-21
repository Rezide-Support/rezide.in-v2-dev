"use client";

import { memo, useCallback, useMemo, type ComponentProps } from "react";
import { PropertyPhotoCard, PropertyRow } from "@/features/properties/property-card";
import type { Property } from "@/types/models";
import { useHighlight, type HighlightStore } from "./highlight-store";
import { MapExplorer } from "./results-map";

/**
 * A result card beside the map that follows the hovered result. Only the card going on or off
 * re-renders on a hover, not every card and the page (performance audit PERF-11).
 */
export const HighlightableCard = memo(function HighlightableCard({
  store,
  variant,
  property,
  priority,
}: {
  store: HighlightStore;
  variant: "compact" | "photo";
  property: Property;
  priority?: boolean;
}) {
  const highlighted = useHighlight(store, (id) => id === property.id);
  return variant === "compact" ? (
    <PropertyRow property={property} highlighted={highlighted} onHover={store.set} priority={priority} />
  ) : (
    <PropertyPhotoCard property={property} highlighted={highlighted} onHover={store.set} priority={priority} />
  );
});

/**
 * The map view's map, following the hovered result: its pin lights up, and hovering a pin
 * highlights its card. Re-renders on a hover without the page around it (performance audit PERF-11).
 */
export function HighlightedMap({
  store,
  properties,
  ...props
}: Omit<ComponentProps<typeof MapExplorer>, "highlightedId" | "highlightedProperty" | "onHover"> & { store: HighlightStore; properties?: Property[] }) {
  const highlighted = useHighlight(store, (id) => id);
  const highlightedProperty = useMemo(() => properties?.find((property) => property.id === highlighted), [properties, highlighted]);
  // A pin's id may be the listing's code: the card is highlighted by the listing's id.
  const onHover = useCallback(
    (id: string | null) => store.set(properties?.find((property) => property.id === id || property.listingCode === id)?.id ?? id),
    [properties, store],
  );
  return (
    <MapExplorer
      {...props}
      properties={properties}
      highlightedId={highlightedProperty?.listingCode ?? highlighted}
      highlightedProperty={highlightedProperty}
      onHover={onHover}
    />
  );
}
