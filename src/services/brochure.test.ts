import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findBrochureUrl, resetBrochureCache } from "./brochure";
import { brochureUrlFor } from "./property-mapper";

const ID = "65b0c0ffee00000000000001";
const pdf = () => new Response(null, { status: 200, headers: { "content-type": "application/pdf" } });
const missing = () => new Response(null, { status: 404 });
const broken = () => new Response(null, { status: 502 });
const firmmark = (url: string) => url.endsWith("_brochure_firmmark.pdf");

describe("a listing's brochure (PERF-17)", () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    resetBrochureCache();
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });
  const later = (ms: number) => vi.spyOn(Date, "now").mockReturnValue(Date.now() + ms);

  it("prefers the firm-marked copy, and answers repeat clicks for an hour without probing", async () => {
    fetchMock.mockImplementation(async () => pdf());
    const url = await findBrochureUrl(ID);
    expect(url && firmmark(url)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: "HEAD" });
    expect(await findBrochureUrl(ID)).toBe(url);
    later(59 * 60_000);
    expect(await findBrochureUrl(ID)).toBe(url);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    later(61 * 60_000);
    await findBrochureUrl(ID);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("falls back to the plain upload when there is no firm-marked copy", async () => {
    fetchMock.mockImplementation(async (url: string) => (firmmark(url) ? missing() : pdf()));
    expect(await findBrochureUrl(ID)).toBe(brochureUrlFor(ID));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("remembers 'no brochure' for only 5 minutes, so a new upload shows up soon", async () => {
    fetchMock.mockImplementation(async () => missing());
    expect(await findBrochureUrl(ID)).toBeNull();
    expect(await findBrochureUrl(ID)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    later(6 * 60_000);
    fetchMock.mockImplementation(async () => pdf());
    expect(await findBrochureUrl(ID)).not.toBeNull();
  });

  it("doesn't keep an unclear answer (timeout or server error): the next click probes again", async () => {
    fetchMock.mockImplementation(async (url: string) => {
      if (firmmark(url)) throw new DOMException("timed out", "TimeoutError");
      return missing();
    });
    expect(await findBrochureUrl(ID)).toBeNull();
    fetchMock.mockImplementation(async (url: string) => (firmmark(url) ? broken() : missing()));
    expect(await findBrochureUrl(ID)).toBeNull();
    fetchMock.mockImplementation(async () => pdf());
    expect(await findBrochureUrl(ID)).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("shares one probe between visitors who click at the same time", async () => {
    fetchMock.mockImplementation(async () => pdf());
    await Promise.all([findBrochureUrl(ID), findBrochureUrl(ID), findBrochureUrl(ID)]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("ignores a found file that isn't a PDF", async () => {
    fetchMock.mockImplementation(async (url: string) => (firmmark(url) ? new Response(null, { status: 200, headers: { "content-type": "text/html" } }) : missing()));
    expect(await findBrochureUrl(ID)).toBeNull();
  });
});
