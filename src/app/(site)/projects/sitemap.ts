import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { SITE_URL } from "@/lib/site";
import { getProjectSitemapEntries, PROJECTS_PER_SITEMAP, projectSitemapCount } from "@/services/project-sitemap";

/*
 * Project page sitemaps: /projects/sitemap/0.xml, /projects/sitemap/1.xml, … (5,000 projects each),
 * listed in robots.txt (src/app/robots.ts). Each URL is the project's canonical SEO URL, with its
 * main photo for image search.
 */

export async function generateSitemaps() {
  // If the backend can't be read during the build, one file, rather than a failed build (FE-22).
  return Array.from({ length: await projectSitemapCount().catch(() => 1) }, (_, id) => ({ id }));
}

export default async function sitemap(props: { id: Promise<string> }): Promise<MetadataRoute.Sitemap> {
  // Built when requested, not during the build, so a backend outage can't fail the build or bake in an
  // empty sitemap. The entries come from an hourly cache ("use cache"), so requests stay cheap (FE-22).
  await connection();
  const id = Number(await props.id);
  const start = id * PROJECTS_PER_SITEMAP;
  const entries = (await getProjectSitemapEntries()).slice(start, start + PROJECTS_PER_SITEMAP);
  return entries.map((e) => ({
    url: `${SITE_URL}${e.path}`,
    ...(e.updatedAt && !Number.isNaN(Date.parse(e.updatedAt)) ? { lastModified: new Date(e.updatedAt) } : {}),
    changeFrequency: "weekly",
    priority: 0.8,
    ...(e.image ? { images: [e.image] } : {}),
  }));
}
