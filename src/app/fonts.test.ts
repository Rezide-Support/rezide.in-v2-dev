import { expect, it, vi } from "vitest";

type FontOptions = { variable: string; preload?: boolean };
const fonts = vi.hoisted(() => [] as FontOptions[]);
vi.mock("next/font/local", () => ({
  default: (options: FontOptions) => {
    fonts.push(options);
    return { variable: options.variable };
  },
}));

it("preloads only the font every page uses (performance audit PERF-71)", async () => {
  await import("./fonts");
  expect(fonts.length).toBeGreaterThan(1);
  expect(fonts.filter((font) => font.preload !== false).map((font) => font.variable)).toEqual(["--font-montserrat"]);
});
