import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { cachedFile, resetFileCache } = await import("./file-cache");

const KEY = "0123456789abcdef0123";
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
const file = (bytes: Uint8Array, status = 200) => new Response(bytes.slice(), { status });

describe("developer logos through /api/files (incident review FE-21)", () => {
  let fetch: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    resetFileCache();
    fetch = vi.spyOn(globalThis, "fetch");
  });
  afterEach(() => fetch.mockRestore());

  it("downloads a logo once and serves it from memory after that", async () => {
    fetch.mockImplementation(async () => file(SVG));
    await expect(cachedFile(KEY)).resolves.toMatchObject({ ok: true, type: "image/svg+xml" });
    await new Promise((r) => setTimeout(r, 0));
    await expect(cachedFile(KEY)).resolves.toMatchObject({ ok: true, type: "image/svg+xml" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("shares one download between requests that arrive together", async () => {
    fetch.mockImplementation(async () => file(PNG));
    const results = await Promise.all([cachedFile(KEY), cachedFile(KEY), cachedFile(KEY)]);
    expect(results.every((r) => r.ok)).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("refuses a file over the size limit without reading all of it", async () => {
    fetch.mockImplementation(async () => file(new Uint8Array(6 * 1024 * 1024)));
    await expect(cachedFile(KEY)).resolves.toEqual({ ok: false, status: 413, text: "File too large" });
  });

  it("passes on only images, and doesn't keep a failure", async () => {
    fetch.mockImplementationOnce(async () => file(new TextEncoder().encode("plain text")))
      .mockImplementationOnce(async () => file(PNG, 404))
      .mockImplementation(async () => file(PNG));
    await expect(cachedFile(KEY)).resolves.toMatchObject({ ok: false, status: 415 });
    await new Promise((r) => setTimeout(r, 0));
    await expect(cachedFile(KEY)).resolves.toMatchObject({ ok: false, status: 404 });
    await new Promise((r) => setTimeout(r, 0));
    await expect(cachedFile(KEY)).resolves.toMatchObject({ ok: true, type: "image/png" });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("answers 502 when the backend can't be reached", async () => {
    fetch.mockRejectedValue(new TypeError("fetch failed"));
    await expect(cachedFile(KEY)).resolves.toMatchObject({ ok: false, status: 502 });
  });
});
