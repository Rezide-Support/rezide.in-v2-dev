import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { directoryRoute, firmProfileRoute, searchRoute } = await import("./realtor-proxy");
const { resetUpstreamCache } = await import("./rezide-upstream");

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

/** The backend applies the rule (subscribed firms, without the hidden ones) only when asked with realtorDirectory. */
describe("the realtors page's firm rule", () => {
  let fetch: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    resetUpstreamCache();
    fetch = vi.spyOn(globalThis, "fetch");
  });
  afterEach(() => fetch.mockRestore());
  const sent = () => {
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    return { url: new URL(url), body: init.body ? JSON.parse(String(init.body)) : undefined };
  };

  it("is asked for by the directory, with the visitor's filters", async () => {
    fetch.mockImplementation(async () => json({ data: [], broker_count: 0 }));
    const response = await directoryRoute(new Request("http://localhost/api/brokers?page=1&pageSize=6", { method: "POST", body: JSON.stringify({ subRegions: ["Chembur"] }) }));
    expect(response.status).toBe(200);
    expect(sent().body).toMatchObject({ realtorDirectory: true, status: "complete", active_status: "active", subRegions: ["Chembur"] });
  });

  it("is asked for by the search suggestions, with and without a city", async () => {
    fetch.mockImplementation(async () => json({ result: [] }));
    expect((await searchRoute(new Request("http://localhost/api/search?scope=broker&q=asha"))).status).toBe(200);
    expect(sent().url.searchParams.get("realtorDirectory")).toBe("true");
    fetch.mockClear();
    expect((await searchRoute(new Request("http://localhost/api/search?scope=broker&q=asha&city=Navi%20Mumbai"))).status).toBe(200);
    expect(Object.fromEntries(sent().url.searchParams)).toEqual({ realtorDirectory: "true", city: "Navi Mumbai" });
  });

  it("isn't asked for by a firm's profile page", async () => {
    fetch.mockImplementation(async () => json({ data: [{ _id: "f1", general_information: { firm_name: "Rao Realty" } }] }));
    expect((await firmProfileRoute(new Request("http://localhost/api/brokers/profile?name=Rao%20Realty"))).status).toBe(200);
    expect(sent().body).toEqual({ searchParams: "Rao Realty" });
  });
});
