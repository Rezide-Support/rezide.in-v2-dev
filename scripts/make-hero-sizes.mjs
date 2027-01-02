/*
 * Makes the smaller copies of the category banners (public/images/property/<name>-hero.webp), so the
 * server never resizes them (performance audit PERF-57). Run it after replacing a banner photo:
 *
 *   node scripts/make-hero-sizes.mjs
 *
 * The settings are the ones Next's image optimizer used for these banners (WebP, quality 70), and the
 * widths are its default `deviceSizes`, up to the photos' own 2880 px. Keep WIDTHS the same as
 * HERO_WIDTHS in src/content/media.ts. `sharp` comes with Next.
 */
import { stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const WIDTHS = [640, 750, 828, 1080, 1200, 1920, 2048, 2880];
const folder = new URL("../public/images/property/", import.meta.url);

for (const name of ["office", "retail", "land"]) {
  const source = fileURLToPath(new URL(`${name}-hero.webp`, folder));
  for (const width of WIDTHS) {
    const target = fileURLToPath(new URL(`${name}-hero-${width}.webp`, folder));
    await sharp(source).rotate().resize(width, undefined, { withoutEnlargement: true }).webp({ quality: 70 }).toFile(target);
    console.log(`${name}-hero-${width}.webp  ${Math.round((await stat(target)).size / 1024)} KB`);
  }
}
