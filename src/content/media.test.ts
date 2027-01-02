import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { getImageProps } from "next/image";
import sharp from "sharp";
import { HERO_IMAGES, HERO_WIDTHS, heroLoader, thumbnailSrc, unsplash } from "./media";

describe("thumbnailSrc", () => {
  it("requests a smaller width of the same photo", () => {
    const full = unsplash("photo-1545324418-cc1a3fa10c00", 1400);
    const thumb = thumbnailSrc(full);
    expect(thumb).not.toBe(full);
    expect(new URL(thumb).searchParams.get("w")).toBe("480");
    expect(new URL(thumb).pathname).toBe(new URL(full).pathname);
  });

  it("leaves URLs without a width parameter alone", () => {
    expect(thumbnailSrc("https://cdn.example.com/a.jpg")).toBe("https://cdn.example.com/a.jpg");
    expect(thumbnailSrc("/local.jpg")).toBe("/local.jpg");
  });
});

describe("the category banners' ready-made sizes (performance audit PERF-57)", () => {
  const file = (src: string) => join(process.cwd(), "public", src);
  const local = [...new Set(Object.values(HERO_IMAGES).map((hero) => hero.src).filter((src) => src.startsWith("/")))];
  const srcSet = (src: string) => getImageProps({ src, loader: heroLoader(src), alt: "", fill: true, sizes: "100vw", quality: 70 }).props.srcSet ?? "";

  it.each(local)("%s is shown from saved files of the right width, never the image optimizer", async (src) => {
    const entries = srcSet(src).split(", ").map((entry) => entry.split(" "));
    expect(entries.length).toBeGreaterThan(1);
    for (const [url, size] of entries) {
      expect(url).not.toContain("/_next/image");
      expect(existsSync(file(url)), url).toBe(true);
      // As wide as asked for, or the photo's full width on larger screens.
      expect((await sharp(file(url)).metadata()).width).toBe(Math.min(parseInt(size), HERO_WIDTHS[HERO_WIDTHS.length - 1]));
    }
  });

  it("leaves the Unsplash heroes on the image optimizer", () => {
    expect(heroLoader(HERO_IMAGES.homes.src)).toBeUndefined();
  });
});
