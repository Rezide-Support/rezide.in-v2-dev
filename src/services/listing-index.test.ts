import MockAdapter from "axios-mock-adapter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api/client";
import { clearListingIndex, listingIndex, warmListingIndex } from "@/services/listing-index";

const URL = "/inventory/Listing/mobile/all";
const page = (...ids: string[]) => ({ data: ids.map((_id) => ({ _id, listing_type: "home" })), result_sale: ids.length, result_rent: 0 });
const MIN = 60_000;
/** Lets pending promise callbacks (a background refresh) run. */
const settle = () => new Promise((r) => setTimeout(r, 0));

describe("city listing index", () => {
  let backend: MockAdapter;
  let calls = 0;
  beforeEach(() => {
    clearListingIndex();
    calls = 0;
    backend = new MockAdapter(api);
  });
  afterEach(() => {
    backend.restore();
    vi.restoreAllMocks();
  });

  const ids = async (now: number) => (await listingIndex("Mumbai", "buy", "homes", now)).map((p) => p.id);

  it("reuses fresh listings without asking the backend again", async () => {
    backend.onPost(URL).reply(() => (calls++, [200, page("a")]));
    expect(await ids(0)).toEqual(["a"]);
    expect(await ids(2 * MIN)).toEqual(["a"]);
    expect(calls).toBe(1);
  });

  it("serves older listings at once and refreshes them in the background", async () => {
    let next = page("a");
    backend.onPost(URL).reply(() => (calls++, [200, next]));
    await ids(0);
    next = page("b");
    // Past the 3-minute freshness: still answers with what it has, and starts one refresh.
    expect(await ids(4 * MIN)).toEqual(["a"]);
    expect(await ids(4 * MIN)).toEqual(["a"]);
    await settle();
    expect(calls).toBe(2);
    expect(await ids(5 * MIN)).toEqual(["b"]);
  });

  it("keeps the older listings when a refresh fails, and waits before refreshing again", async () => {
    backend.onPost(URL).replyOnce(200, page("a")).onPost(URL).replyOnce(500).onPost(URL).reply(() => (calls++, [200, page("c")]));
    await ids(0);
    expect(await ids(4 * MIN)).toEqual(["a"]);
    await settle();
    // Within the back-off: still the older listings, and no new refresh.
    expect(await ids(4 * MIN)).toEqual(["a"]);
    await settle();
    expect(calls).toBe(0);
    // After the back-off: one refresh, then the new listings.
    expect(await ids(5 * MIN)).toEqual(["a"]);
    await settle();
    expect(calls).toBe(1);
    expect(await ids(5 * MIN)).toEqual(["c"]);
  });

  it("does not retry a failed cold load until the back-off has passed", async () => {
    backend.onPost(URL).replyOnce(500).onPost(URL).reply(() => (calls++, [200, page("a")]));
    await expect(ids(0)).rejects.toBeDefined();
    await settle();
    await expect(ids(10_000)).rejects.toMatchObject({ status: 503 });
    expect(calls).toBe(0);
    expect(await ids(31_000)).toEqual(["a"]);
    expect(calls).toBe(1);
  });

  it("times the back-off from when a slow cold load failed, not from when it started (PERF-32)", async () => {
    let clock = 1_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => clock);
    let fail: (reply: [number]) => void = () => undefined;
    backend.onPost(URL).replyOnce(() => new Promise<[number]>((resolve) => (fail = resolve)));
    backend.onPost(URL).reply(() => (calls++, [200, page("a")]));
    const first = ids(0);
    await settle();
    // The load takes 45 s, longer than the 30 s back-off, and then fails.
    clock += 45_000;
    fail([500]);
    await expect(first).rejects.toBeDefined();
    await settle();
    // 10 s after the failure: still backing off, so no new load.
    await expect(ids(55_000)).rejects.toMatchObject({ status: 503 });
    expect(calls).toBe(0);
    // 31 s after the failure: one new load.
    expect(await ids(76_000)).toEqual(["a"]);
    expect(calls).toBe(1);
  });

  it("shares a slow first load instead of starting a second one (PERF-32)", async () => {
    let finish: (reply: [number, unknown]) => void = () => undefined;
    backend.onPost(URL).reply(() => (calls++, new Promise<[number, unknown]>((resolve) => (finish = resolve))));
    const first = ids(0);
    await settle();
    // Past the 3-minute freshness while the first load is still running: it is reused.
    const second = ids(4 * MIN);
    await settle();
    expect(calls).toBe(1);
    finish([200, page("a")]);
    expect(await first).toEqual(["a"]);
    expect(await second).toEqual(["a"]);
    expect(calls).toBe(1);
  });

  it("requests at most 4 pages at a time", async () => {
    let inFlight = 0;
    let peak = 0;
    // 2,000 listings: 20 pages of 100 (the shared page-size cap).
    backend.onPost(URL).reply((config) => {
      const n = JSON.parse(config.data).page as number;
      inFlight++;
      peak = Math.max(peak, inFlight);
      return new Promise((resolve) =>
        setTimeout(() => {
          inFlight--;
          resolve([200, { data: [{ _id: `p${n}`, listing_type: "home" }], result_sale: 2000, result_rent: 0 }]);
        }, 5),
      );
    });
    expect(await ids(0)).toHaveLength(20);
    expect(peak).toBeLessThanOrEqual(4);
  });

  it("keeps a city outside the site's list in its own small cache", async () => {
    backend.onPost(URL).reply(() => (calls++, [200, page("x")]));
    await listingIndex("Nowhere", "buy", "homes", 0);
    await listingIndex("Nowhere", "buy", "homes", 0);
    expect(calls).toBe(1);
  });

  it("evicts the least recently used city, not the one just read", async () => {
    backend.onPost(URL).reply(() => (calls++, [200, page("a")]));
    const cities = ["Mumbai", "Pune", "Thane", "Delhi", "Noida", "Chennai", "Kolkata", "Lucknow", "Gurugram", "Hyderabad"];
    // Fill the cache to its 30 entries: 10 cities × 3 categories.
    const keys = cities.flatMap((city) => (["homes", "offices", "retail"] as const).map((category) => [city, category] as const));
    for (const [city, category] of keys) await listingIndex(city, "buy", category, 0);
    expect(calls).toBe(30);
    // Read the oldest one, then add one more: the second-oldest is evicted instead.
    await listingIndex("Mumbai", "buy", "homes", 0);
    await listingIndex("Bengaluru", "buy", "homes", 0);
    expect(calls).toBe(31);
    await listingIndex("Mumbai", "buy", "homes", 0);
    expect(calls).toBe(31);
    await listingIndex("Mumbai", "buy", "offices", 0);
    expect(calls).toBe(32);
  });

  it("waits for a new load when the listings are over an hour old", async () => {
    let next = page("a");
    backend.onPost(URL).reply(() => [200, next]);
    await ids(0);
    next = page("b");
    expect(await ids(61 * MIN)).toEqual(["b"]);
  });

  it("warms the index without waiting, and the next request reuses that load", async () => {
    backend.onPost(URL).reply(() => (calls++, [200, page("a")]));
    warmListingIndex("Mumbai", "buy", "homes");
    expect((await listingIndex("Mumbai", "buy", "homes")).map((p) => p.id)).toEqual(["a"]);
    expect(calls).toBe(1);
  });
});
