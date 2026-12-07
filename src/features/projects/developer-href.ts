import { projectSearchHref } from "@/features/search/criteria";
import { developerPath } from "@/lib/developer-url";
import type { Project } from "@/types/models";

/**
 * Where a project's developer links to, as on rezide.in: the developer's own page, or a search
 * for their projects in the city when the record doesn't say which developer it is.
 */
export function projectDeveloperHref(p: Pick<Project, "city" | "developer" | "developerProfile">): string {
  const profile = p.developerProfile;
  return profile?.id ? developerPath({ id: profile.id, slug: profile.slug }) : projectSearchHref({ city: p.city, q: profile?.name || p.developer });
}
