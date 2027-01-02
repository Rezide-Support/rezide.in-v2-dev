/*
 * Makes smaller copies of the footer logo and the large team photos, so the server doesn't open a
 * very large original each time it makes a display size (performance audit PERF-67). Run it after
 * replacing one of these images:
 *
 *   node scripts/make-small-images.mjs
 *
 * 640 px is the largest logo size the site asks for. The photos are shown at up to 400 px (1200 px on
 * the sharpest phones); 1600 px keeps every size made from them as sharp as before. The logo stays
 * a lossless PNG, and the photos use a high quality because Next's image optimizer compresses them
 * once more. `sharp` comes with Next.
 */
import { stat } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const IMAGES = [
  { source: "footer-logo.png", target: "footer-logo-640.png", width: 640 },
  { source: "about/team/viraj-bhatia1.webp", target: "about/team/viraj-bhatia1-1600.webp", width: 1600 },
  { source: "about/team/rukmani-chalsey1.webp", target: "about/team/rukmani-chalsey1-1600.webp", width: 1600 },
];
const folder = new URL("../public/images/", import.meta.url);

for (const { source, target, width } of IMAGES) {
  const file = fileURLToPath(new URL(target, folder));
  const image = sharp(fileURLToPath(new URL(source, folder))).rotate().resize(width, undefined, { withoutEnlargement: true });
  await (target.endsWith(".png") ? image.png({ compressionLevel: 9 }) : image.webp({ quality: 90 })).toFile(file);
  console.log(`${target}  ${Math.round((await stat(file)).size / 1024)} KB`);
}
