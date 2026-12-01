import MockAdapter from "axios-mock-adapter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api/client";
import { fetchCityName, resetServerCityMaster } from "@/services/locations";

const MASTER = "/master/city/search";
const rows = { data: [{ _id: "c1", label: "Mumbai" }, { _id: "c2", label: "Bangalore" }] };

describe("city master on the server (incident review FE-16)", () => {
  let backend: MockAdapter;
  beforeEach(() => {
    resetServerCityMaster();
    backend = new MockAdapter(api);
    // No `window`, as on the server: the city master takes its server path.
    vi.stubGlobal("window", undefined);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    backend.restore();
  });

  it("downloads the city list once and reuses it for later page views", async () => {
    backend.onGet(MASTER).reply(200, rows);
    await expect(fetchCityName("c1")).resolves.toBe("Mumbai");
    await expect(fetchCityName("c2")).resolves.toBe("Bengaluru");
    await Promise.all([fetchCityName("c1"), fetchCityName("c2")]);
    expect(backend.history.get.filter((r) => r.url === MASTER)).toHaveLength(1);
  });

  it("doesn't keep a failure: the next page view tries again", async () => {
    backend.onGet(MASTER).replyOnce(500).onGet(MASTER).reply(200, rows);
    await expect(fetchCityName("c1")).rejects.toBeDefined();
    await new Promise((r) => setTimeout(r, 0));
    await expect(fetchCityName("c1")).resolves.toBe("Mumbai");
    expect(backend.history.get.filter((r) => r.url === MASTER)).toHaveLength(2);
  });
});
