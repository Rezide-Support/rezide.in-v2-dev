import { afterEach, describe, expect, it, vi } from "vitest";
import { getPublicListingFile, listingFileHref, listingFileIdsFromSegment, validListingFileIds } from "./public-listing-files";

const ids = ["6b0913fae4a76dcd824d2185", "6b06dda4020601f5a2e9bffb", "6b0686e5020601f5a2b90577", "687b480340723c35cd331052"];
const ready = { viewUrl: "https://api.rezide.in/view?v=123", downloadUrl: "https://api.rezide.in/download?v=123", fileName: "Listing.pdf" };
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("public listing files", () => {
  it("validates project comparisons and opens their own website viewer", () => {
    expect(validListingFileIds("project-comparison", ids)).toBe(true);
    expect(validListingFileIds("project-comparison", [ids[0]])).toBe(false);
    expect(validListingFileIds("project-comparison", [ids[0], ids[0]])).toBe(false);
    expect(listingFileHref("project-comparison", ids)).toBe(`/compare/projects/${ids.join(",")}`);
  });
  it("requests project brochures without credentials and accepts download-only responses", async () => {
    const file = { viewUrl: null, downloadUrl: "https://api.rezide.in/builder.pdf?v=42" };
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify(file), { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    expect(await getPublicListingFile("project-brochure", [ids[0]])).toEqual(file);
    expect(fetcher).toHaveBeenCalledWith(`https://api.rezide.in/v1/pdf/public/project-brochure?ids=${ids[0]}`, expect.objectContaining({ credentials: "omit" }));
    expect(fetcher.mock.calls[0][1]).not.toHaveProperty("headers");
  });
  it("preserves the missing brochure error code", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ code: "NO_BROCHURE", message: "No brochure for this project yet." }), { status: 404 })));
    await expect(getPublicListingFile("project-brochure", [ids[0]])).rejects.toMatchObject({ code: "NO_BROCHURE", status: 404 });
  });
  it("reads both encoded and literal commas in comparison route parameters", () => {
    expect(listingFileIdsFromSegment(ids.join(","))).toEqual(ids);
    expect(listingFileIdsFromSegment(encodeURIComponent(ids.join(",")))).toEqual(ids);
    expect(validListingFileIds("listing-comparison", listingFileIdsFromSegment(encodeURIComponent(ids.join(","))))).toBe(true);
    expect(listingFileIdsFromSegment("%invalid")).toEqual([]);
  });
  it("accepts one brochure and two to four distinct comparison listing IDs", () => {
    expect(validListingFileIds("listing-brochure", [ids[0]])).toBe(true);
    expect(validListingFileIds("listing-brochure", ids.slice(0, 2))).toBe(false);
    expect(validListingFileIds("listing-comparison", ids.slice(0, 2))).toBe(true);
    expect(validListingFileIds("listing-comparison", ids)).toBe(true);
    expect(validListingFileIds("listing-comparison", [ids[0], ids[0]])).toBe(false);
    expect(validListingFileIds("listing-comparison", ["bad", ids[0]])).toBe(false);
    expect(listingFileHref("listing-brochure", [ids[0]])).toBe(`/brochure/listing/${ids[0]}`);
    expect(listingFileHref("listing-comparison", ids)).toBe(`/compare/listings/${ids.join(",")}`);
  });

  it("uses the public API without auth or cookies and preserves the returned URLs", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify(ready), { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    expect(await getPublicListingFile("listing-comparison", ids)).toEqual(ready);
    expect(fetcher).toHaveBeenCalledWith(`https://api.rezide.in/v1/pdf/public/listing-comparison?ids=${encodeURIComponent(ids.join(","))}`, expect.objectContaining({ credentials: "omit", cache: "no-store" }));
    expect(fetcher.mock.calls[0][1]).not.toHaveProperty("headers");
  });

  it("waits the supplied retry interval after 202 and polls the same URL", async () => {
    vi.useFakeTimers();
    const fetcher = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ retryAfterSeconds: 3 }), { status: 202 })).mockResolvedValueOnce(new Response(JSON.stringify(ready), { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    const result = getPublicListingFile("listing-brochure", [ids[0]]);
    await vi.advanceTimersByTimeAsync(2999);
    expect(fetcher).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await result).toEqual(ready);
    expect(fetcher.mock.calls[0][0]).toBe(fetcher.mock.calls[1][0]);
  });

  it("shows backend errors unchanged", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: "This is not available." }), { status: 404 })));
    await expect(getPublicListingFile("listing-brochure", [ids[0]])).rejects.toThrow("This is not available.");
  });

  it("cancels polling when the viewer closes", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({ retryAfterSeconds: 3 }), { status: 202 }));
    vi.stubGlobal("fetch", fetcher);
    const result = getPublicListingFile("listing-brochure", [ids[0]], controller.signal);
    const assertion = expect(result).rejects.toMatchObject({ name: "AbortError" });
    await vi.advanceTimersByTimeAsync(0);
    controller.abort();
    await assertion;
    await vi.advanceTimersByTimeAsync(5000);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
