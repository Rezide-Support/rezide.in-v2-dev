import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { TEAM } from "./about-content";

describe("team photos", () => {
  it.each(TEAM.map((m) => [m.name, m.image]))("%s's photo exists and isn't far larger than it is shown", async (_name, image) => {
    const { width } = await sharp(readFileSync(join(process.cwd(), "public", image))).metadata();
    // Shown at up to 400 px, so the sharpest phones need 1200 px.
    expect(width).toBeGreaterThanOrEqual(1200);
    expect(width).toBeLessThanOrEqual(1600);
  });
});
