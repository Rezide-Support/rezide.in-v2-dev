import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const ID = "66f3ca67d7f5683ae57720fa";
const lookup = vi.hoisted(() => ({ byIds: vi.fn() }));
vi.mock("@/services/projects", () => ({ getProjectsByIds: lookup.byIds }));
vi.mock("@/services/project-city-index", () => ({ isProjectCityIndexReady: () => true }));

const { proxy } = await import("@/proxy");

describe("old project links (performance audit PERF-24)", () => {
  afterEach(() => vi.useRealTimers());

  it("redirects to the project's address and leaves no lookup timer behind", async () => {
    vi.useFakeTimers();
    lookup.byIds.mockResolvedValueOnce({ items: [{ id: ID, slug: "mumbai/lodha-venezia" }] });
    const response = await proxy(new NextRequest(`https://rezide.test/projects/${ID}`));
    expect(response.status).toBe(308);
    expect(new URL(response.headers.get("location")!).pathname).not.toBe(`/projects/${ID}`);
    // The 10-second safety timer is cleared once the lookup is done.
    expect(vi.getTimerCount()).toBe(0);
  });

  it("still gives up on a slow lookup after 10 seconds, and the page loads by id", async () => {
    vi.useFakeTimers();
    const slowId = "66f3ca67d7f5683ae57720fb";
    lookup.byIds.mockReturnValueOnce(new Promise(() => undefined));
    const pending = proxy(new NextRequest(`https://rezide.test/projects/${slowId}`));
    await vi.advanceTimersByTimeAsync(10_000);
    const response = await pending;
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });
});
