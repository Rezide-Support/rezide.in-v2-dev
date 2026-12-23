import { Bath, BedDouble, Building2, Car, Sofa, Store } from "lucide-react";
import type { Property } from "@/types/models";

export function listingFactLabel(value: string) {
  const label = value.trim();
  return !label || /^[-\u2013\u2014\u2212]+$|^not provided$|^0\s+baths?$/i.test(label) ? "NA" : label;
}

export function listingSpecs(p: Property) {
  const office = p.category === "offices" || /office/i.test(p.unitType || p.specs[0]?.value || "");
  const retail = p.category === "retail" || /shop|showroom/i.test(p.unitType || p.specs[0]?.value || "");
  return [
    { Icon: retail ? Store : office ? Building2 : BedDouble, label: retail ? "Retail type" : office ? "Office type" : "Bedrooms", value: office || retail ? p.specs[0]?.value || p.unitType || "NA" : p.bhk ? `${p.bhk} BHK` : p.specs[0]?.value || p.unitType || "NA" },
    { Icon: Bath, label: "Bathrooms", value: p.bathrooms ? `${p.bathrooms} ${p.bathrooms === 1 ? "Bath" : "Baths"}` : "NA" },
    { Icon: Car, label: "Parking", value: p.parking ? `${p.parking} ${p.parking === 1 ? "Park" : "Parks"}` : "NA" },
    { Icon: Sofa, label: "Furnishing", value: p.furnishing || p.specs.find(spec => spec.label === "Furnishing")?.value || "NA" },
  ];
}
