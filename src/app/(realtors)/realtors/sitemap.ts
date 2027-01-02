import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getLearningModules } from "@/features/realtor-site/learning.server";
import { REALTOR_PATHS, learningModulePath } from "@/features/realtor-site/paths";
import { SITE_URL } from "@/lib/site";

/** /realtors/sitemap.xml, listed in robots.txt. Without /realtors/why-rezide, whose canonical address is /realtors. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const modules = await getLearningModules().catch(() => []);
  const paths = [...Object.values(REALTOR_PATHS).filter((p) => p !== REALTOR_PATHS.why), ...modules.map((m) => learningModulePath(m.id))];
  return paths.map((path) => ({ url: `${SITE_URL}${path}`, changeFrequency: "monthly", priority: path === REALTOR_PATHS.home ? 0.9 : 0.6 }));
}
