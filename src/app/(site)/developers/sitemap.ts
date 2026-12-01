import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { SITE_URL } from "@/lib/site";
import { DEVELOPERS_PER_SITEMAP, developerSitemapCount, getDeveloperSitemapEntries } from "@/services/developer-sitemap";

/*
 * Developer page sitemaps: /developers/sitemap/0.xml, … (5,000 developers each), listed in
 * robots.txt (src/app/robots.ts). Each URL is the developer's canonical SEO URL.
 */

export async function generateSitemaps() {
  // If the backend can't be read during the build, one file, rather than a failed build (FE-22).
  return Array.from({ length: await developerSitemapCount().catch(() => 1) }, (_, id) => ({ id }));
}

export default async function sitemap(props: { id: Promise<string> }): Promise<MetadataRoute.Sitemap> {
  // Built when requested, not during the build, so a backend outage can't fail the build or bake in an
  // empty sitemap. The entries come from an hourly cache ("use cache"), so requests stay cheap (FE-22).
  await connection();
  const id = Number(await props.id);
  const start = id * DEVELOPERS_PER_SITEMAP;
  const entries = (await getDeveloperSitemapEntries()).slice(start, start + DEVELOPERS_PER_SITEMAP);
  return entries.map((e) => ({
    url: `${SITE_URL}${e.path}`,
    ...(e.updatedAt && !Number.isNaN(Date.parse(e.updatedAt)) ? { lastModified: new Date(e.updatedAt) } : {}),
    changeFrequency: "monthly",
    priority: 0.6,
  }));
}
