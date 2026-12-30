import { formatArea } from "@/lib/format";
import type { Property } from "@/types/models";

export type FieldRow = { label: string; value: string };

const na = (v: string | number | undefined | null) => (v === undefined || v === null || v === "" ? "-" : String(v));

export const directionCode = (value?: string) => {
  const codes: Record<string, string> = { north: "N", south: "S", east: "E", west: "W", northeast: "NE", northwest: "NW", southeast: "SE", southwest: "SW" };
  return value ? codes[value.trim().toLowerCase().replace(/[\s-]+/g, "")] ?? value : "-";
};

const AREA_LABELS: Record<string, string> = {
  total_usable_area: "Usable Area",
  rera_area: "Rera Area",
  built_up_area: "Build Up Area",
  carpet_area: "Carpet Area",
};

/**
 * Rows for the v1 "Property" info tab. Fields that don't apply to the
 * category are left out; applicable fields with no data show "-".
 */
export function propertyFields(p: Property): FieldRow[] {
  const homes = p.category === "homes";
  const rows: FieldRow[] = [
    { label: "City", value: na(p.city) },
    { label: "Region", value: na(p.region) },
    { label: "Sub region", value: na(p.subRegion ?? p.locality) },
    { label: "Locality", value: na(p.localityName?.trim()) },
    { label: "Project type", value: na(p.projectType) },
    { label: "Unit type", value: na(p.unitType) },
  ];
  if (homes) {
    rows.push(
      { label: "Vastu: entry", value: directionCode(p.vastuEntry) },
      { label: "Vastu: exit", value: directionCode(p.vastuExit) },
      { label: "View", value: na(p.view) },
      { label: "Flooring", value: na(p.flooring) },
      { label: "BHK", value: p.unitType === "Studio" ? "Studio" : na(p.bhk === undefined ? undefined : `${p.bhk} BHK`) },
      { label: "No. of balconies", value: na(p.balconies) },
      { label: "No. of bathrooms", value: na(p.bathrooms) },
      { label: "No. of parkings", value: na(p.parking) },
      { label: "No. of lifts", value: na(p.lifts) },
    );
  } else {
    if (p.facing) rows.push({ label: "Facing", value: p.facing });
    if (p.flooring) rows.push({ label: "Flooring", value: p.flooring });
    // Category-specific specs (seats, clear height, road width, ...).
    for (const s of p.specs) if (s.label !== "Facing") rows.push({ label: s.label, value: s.value });
    if (p.lifts !== undefined) rows.push({ label: "No. of lifts", value: String(p.lifts) });
  }
  const areaKey = p.areaType?.trim().toLowerCase().replace(/[\s-]+/g, "_");
  rows.push({
    label: (areaKey && AREA_LABELS[areaKey]) || p.areaType || `${p.areaBasis} area`,
    value: p.areaKnown === false ? "-" : formatArea(p.areaSqft).replace(/ sq ft$/, " sq. ft."),
  });
  return rows;
}
