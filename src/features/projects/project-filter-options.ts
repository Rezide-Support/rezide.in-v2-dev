/** rezide.in's project types; the backend filters on these ids. */
const PROJECT_TYPE_OPTIONS = [
  { value: "650c671ba3021fab1835c038", label: "Gated Amenities" },
  { value: "65320fb5d47054bedb0a9c28", label: "Gated No Amenities" },
  { value: "650c6732a3021fab1835c045", label: "Standalone" },
  { value: "655ca24bce88a45e413f05bc", label: "Standalone No Amenities" },
];
const PROJECT_UNIT_TYPES = ["Studio", "Apartment", "Jodi", "Duplex", "Penthouse", "Independent floor", "Independent house", "Villa"];
const PROJECT_BHK_OPTIONS = ["1 BHK", "1.5 BHK", "2 BHK", "2.5 BHK", "3 BHK", "3.5 BHK", "4 BHK", "4.5 BHK", "5 BHK", "5+ BHK"];
/** "Project With Video / VR". */
const PROJECT_MEDIA_OPTIONS = ["Video", "VR Tour"];
// Preserve the API spelling while accepting mixed-case links and project type labels.
export const projectFilterOptions = {
  projectTypes: PROJECT_TYPE_OPTIONS,
  unitTypes: PROJECT_UNIT_TYPES.map((value) => ({ value, label: value.replace(/\b[a-z]/g, (letter) => letter.toUpperCase()) })),
  bhk: PROJECT_BHK_OPTIONS.map((value) => ({ value, label: value })),
  media: PROJECT_MEDIA_OPTIONS.map((value) => ({ value, label: value })),
};

export function normalizeProjectFilters(key: keyof typeof projectFilterOptions, values: string[]) {
  return [...new Set(values.map((value) => {
    const lower = value.toLowerCase();
    return projectFilterOptions[key].find((o) => o.value.toLowerCase() === lower || o.label.toLowerCase() === lower)?.value ?? value;
  }))];
}
