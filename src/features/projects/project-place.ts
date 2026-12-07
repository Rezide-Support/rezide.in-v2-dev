import type { Project } from "@/types/models";

/**
 * rezide.in's place line for a project: "Momin Nagar, Jogeshwari West", the locality and its
 * sub-region, or "Momin Nagar, Mumbai" when there's no sub-region or it repeats the locality.
 */
export const projectPlace = (p: Pick<Project, "locality" | "subRegion" | "city">) =>
  `${p.locality}, ${p.subRegion && p.subRegion !== p.locality ? p.subRegion : p.city}`;
