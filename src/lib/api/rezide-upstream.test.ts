import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { upstream, resetUpstreamCache } = await import("./rezide-upstream");

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const directoryPage = (filters: object) => upstream("/brokers/filter/web?page=1&pageSize=100", { status: "complete", ...filters }, 60);

describe("backend reads through upstream() (incident review FE-9)", () => {
  let fetch: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    resetUpstreamCache();
    fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async () => json({ data: [], broker_count: 0 }));
  });
  afterEach(() => {
    fetch.mockRestore();
    vi.useRealTimers();
  });

  it("shares a directory page between visitors for its cache time", async () => {
    await directoryPage({});
    await directoryPage({});
    await Promise.all([directoryPage({}), directoryPage({})]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("keeps different filters apart", async () => {
    await directoryPage({});
    await directoryPage({ specialization: ["Residential"] });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("asks the backend again once the cache time has passed", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(0);
    await directoryPage({});
    await new Promise((r) => setTimeout(r, 0));
    vi.setSystemTime(59_000);
    await directoryPage({});
    expect(fetch).toHaveBeenCalledTimes(1);
    vi.setSystemTime(61_000);
    await directoryPage({});
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("never caches calls without a cache time (forms, searches)", async () => {
    await upstream("/lead/receive", { name: "A" });
    await upstream("/lead/receive", { name: "A" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("doesn't keep a failure: the next request tries again", async () => {
    fetch.mockImplementationOnce(async () => json({ message: "down" }, 500));
    await expect(directoryPage({})).rejects.toMatchObject({ status: 502 });
    await new Promise((r) => setTimeout(r, 0));
    await expect(directoryPage({})).resolves.toMatchObject({ broker_count: 0 });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("keeps cached answers in memory only, never also in Next's data cache (PERF-23)", async () => {
    await upstream("/brokers/get-broker/abc", undefined, 60);
    await upstream("/brokers/get-broker/abc", undefined, 60);
    expect(fetch).toHaveBeenCalledTimes(1); // the repeat came from memory
    const init = fetch.mock.calls[0][1] as RequestInit & { next?: unknown };
    expect(init.cache).toBe("no-store");
    expect(init.next).toBeUndefined();
  });
});
