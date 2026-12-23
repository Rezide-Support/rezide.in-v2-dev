import MockAdapter from "axios-mock-adapter";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api/client";
import { isProjectCityIndexReady, projectCityLookup, resetProjectCityIndex, withSearchCity } from "@/services/project-city-index";

const LOCALITIES = "/Repository/Locality/filter";
const PROJECTS = "/Inventory/project/filter/new";
const MIN = 60_000;
/** Lets pending promise callbacks (a background build) run. */
const settle = () => new Promise((r) => setTimeout(r, 0));

describe("project city index", () => {
  let backend: MockAdapter;
  let builds = 0;
  let projectId = "p1";
  beforeEach(() => {
    resetProjectCityIndex();
    builds = 0;
    projectId = "p1";
    backend = new MockAdapter(api);
    backend.onPost(LOCALITIES).reply(200, { data: [{ general_information: { city: { name: "Mumbai" } } }], result_count: 1 });
    // One project download per build (the city list itself is kept for a day).
    backend.onPost(PROJECTS).reply(() => (builds++, [200, { data: [{ _id: projectId }], result_count: 1 }]));
  });
  afterEach(() => {
    backend.restore();
    vi.restoreAllMocks();
  });

  it("never makes a request wait for a cold build", async () => {
    const cityOf = await projectCityLookup({ now: 0 });
    // Answered at once, before the build has finished: no city known yet.
    expect(cityOf("p1")).toBeUndefined();
    expect(isProjectCityIndexReady()).toBe(false);
    await settle();
    await settle();
    expect(isProjectCityIndexReady()).toBe(true);
    expect((await projectCityLookup({ now: 0 }))("p1")).toBe("Mumbai");
    expect(builds).toBe(1);
  });

  it("waits for the build when asked (the sitemap)", async () => {
    expect((await projectCityLookup({ wait: true, now: 0 }))("p1")).toBe("Mumbai");
  });

  it("serves the expired index while one refresh runs, then the new one", async () => {
    await projectCityLookup({ wait: true, now: 0 });
    projectId = "p2";
    const stale = await projectCityLookup({ now: 181 * MIN });
    expect(stale("p1")).toBe("Mumbai");
    await projectCityLookup({ now: 181 * MIN });
    await settle();
    await settle();
    expect(builds).toBe(2);
    expect((await projectCityLookup({ now: 182 * MIN }))("p2")).toBe("Mumbai");
  });

  it("keeps the last good index when a refresh fails, and waits before trying again", async () => {
    await projectCityLookup({ wait: true, now: 0 });
    backend.reset();
    backend.onPost(LOCALITIES).reply(200, { data: [{ general_information: { city: { name: "Mumbai" } } }], result_count: 1 });
    backend.onPost(PROJECTS).reply(() => (builds++, [500]));
    await projectCityLookup({ now: 181 * MIN });
    await settle();
    await settle();
    expect(builds).toBe(2);
    // Within the back-off: the old index, and no new build.
    expect((await projectCityLookup({ now: 181 * MIN + 30_000 }))("p1")).toBe("Mumbai");
    await settle();
    expect(builds).toBe(2);
    // After the back-off: one new attempt.
    await projectCityLookup({ now: 183 * MIN });
    await settle();
    expect(builds).toBe(3);
  });

  it("times the back-off from when a slow build failed, not from when it started (PERF-32)", async () => {
    let clock = 1_000_000;
    vi.spyOn(Date, "now").mockImplementation(() => clock);
    let fail: (reply: [number]) => void = () => undefined;
    backend.reset();
    backend.onPost(LOCALITIES).reply(200, { data: [{ general_information: { city: { name: "Mumbai" } } }], result_count: 1 });
    backend.onPost(PROJECTS).replyOnce(() => (builds++, new Promise<[number]>((resolve) => (fail = resolve))));
    backend.onPost(PROJECTS).reply(() => (builds++, [200, { data: [{ _id: "p1" }], result_count: 1 }]));
    await projectCityLookup({ now: 0 });
    await settle();
    await settle();
    expect(builds).toBe(1);
    // The build takes 4 minutes, far longer than the 60 s back-off, and then fails.
    clock += 4 * MIN;
    fail([500]);
    await settle();
    await settle();
    // 30 s after the failure: still backing off, so no new build.
    await projectCityLookup({ now: 4 * MIN + 30_000 });
    await settle();
    await settle();
    expect(builds).toBe(1);
    // 61 s after the failure: one new build.
    await projectCityLookup({ now: 4 * MIN + 61_000 });
    await settle();
    await settle();
    expect(builds).toBe(2);
  });

  it("falls back to the searched city for projects it doesn't know", () => {
    const cityOf = withSearchCity((id) => (id === "known" ? "Thane" : undefined), "Mumbai");
    expect(cityOf("known")).toBe("Thane");
    expect(cityOf("other")).toBe("Mumbai");
    expect(withSearchCity(() => undefined, "")("other")).toBeUndefined();
  });
});
