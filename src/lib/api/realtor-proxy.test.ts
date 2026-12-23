import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

vi.mock("next/server", async (importOriginal) => ({
  ...await importOriginal<typeof import("next/server")>(),
  connection: vi.fn(),
}));

const { directoryOptionsRoute, directoryRoute, firmListingsRoute, personProfileRoute, resetDirectoryOptions, resetPersonCache } = await import("./realtor-proxy");
const { resetSearchLimits } = await import("./search-guard");
const { frontendService } = await import("@/services/frontend-service");
const { default: MockAdapter } = await import("axios-mock-adapter");
const { resetUpstreamCache } = await import("./rezide-upstream");

const ID = "64b263414a6652391296cb74";
const ask = (id = ID) => personProfileRoute(new Request(`http://localhost/api/brokers/person?lookupId=${id}`));
const broker = { data: { agent: { _id: "agent-1", fname: "Asha", lname: "Rao" }, general_information: { firm_name: "Rao Realty" } } };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("realtor person lookups (incident review FE-8)", () => {
  let fetch: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    resetPersonCache();
    resetUpstreamCache();
    fetch = vi.spyOn(globalThis, "fetch");
  });
  afterEach(() => fetch.mockRestore());

  it("reuses a realtor's profile for later cards and visitors", async () => {
    fetch.mockImplementation(async () => json(broker));
    expect(await (await ask()).json()).toMatchObject({ name: "Asha Rao", firmName: "Rao Realty" });
    expect(await (await ask()).json()).toMatchObject({ name: "Asha Rao" });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("keeps the names of the realtor's sub regions and localities", async () => {
    const place = (label: string) => ({ _id: label, value: label, label });
    fetch.mockImplementation(async () => json({ role: "manager", firm_id: "f1", general_information: { firm_name: "AssetPro", specialization: [] },
      manager: { _id: ID, fname: "Gautam", lname: "Rao", Specialization: "", Sub_regions: [place("Andheri West"), place("Bandra East")], localities: [place("Bandra Fort")], projects: [] } }));
    expect(await (await ask()).json()).toMatchObject({ subRegions: ["Andheri West", "Bandra East"], localities: ["Bandra Fort"], projects: [], specializations: [] });
  });

  it.each([
    ["agent", { value: 2023 }, "2023"],
    ["manager", { value: "2018" }, "2018"],
    ["agent", undefined, ""],
  ])("uses the %s year for Working since", async (role, operatingSince, expected) => {
    fetch.mockImplementation(async () => json({
      role,
      agent: { _id: "agent-1", operating_since: role === "agent" ? operatingSince : { value: 2023 } },
      manager: { _id: "manager-1", operating_since: role === "manager" ? operatingSince : { value: 2018 } },
      general_information: { firm_name: "Rao Realty", operating_since: { value: 2004 } },
    }));
    expect(await (await ask()).json()).toMatchObject({ since: expected });
  });

  it("shows the realtor's own specializations, else their firm's, as the directory card does", async () => {
    const firm = { firm_name: "Creative Realtors", specialization: [{ _id: "s1", value: "v1", label: "Residential Lease" }, { _id: "s2", value: "v2", label: "Residential Outright" }] };
    const specializationsOf = async (details: object, info: object = firm) => {
      resetPersonCache();
      resetUpstreamCache();
      fetch.mockImplementation(async () => json({ firm_id: "f1", general_information: info, manager: { _id: ID, fname: "Naresh", ...details } }));
      return (await (await ask()).json()).specializations;
    };
    expect(await specializationsOf({ Specialization: "" })).toEqual(["Residential Lease", "Residential Outright"]);
    expect(await specializationsOf({ specialization: [] })).toEqual(["Residential Lease", "Residential Outright"]);
    expect(await specializationsOf({ specialization: [{ label: "Bank Auctions" }] })).toEqual(["Bank Auctions"]);
    expect(await specializationsOf({ Specialization: "Land" })).toEqual(["Land"]);
    expect(await specializationsOf({ Specialization: "" }, { firm_name: "AssetPro", specialization: [] })).toEqual([]);
  });

  it("shares one backend call between lookups that arrive together", async () => {
    fetch.mockImplementation(async () => json(broker));
    const responses = await Promise.all([ask(), ask(), ask()]);
    expect(responses.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("doesn't keep a backend failure: the next lookup tries again", async () => {
    fetch.mockImplementationOnce(async () => json({ message: "down" }, 500)).mockImplementation(async () => json(broker));
    expect((await ask()).status).toBe(502);
    await new Promise((r) => setTimeout(r, 0));
    expect((await ask()).status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("remembers an unknown realtor briefly", async () => {
    fetch.mockImplementation(async () => json({ data: {} }));
    expect((await ask()).status).toBe(404);
    await new Promise((r) => setTimeout(r, 0));
    expect((await ask()).status).toBe(404);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe("a realtor's listings (/api/brokers/listings?broker_id)", () => {
  const SERVICE = "http://frontend-service.test";
  const BROKER = "67f0e8445817e6ef8d80f824";
  const listings = (qs: string) => firmListingsRoute(new Request(`http://localhost/api/brokers/listings?${qs}`));
  let service: InstanceType<typeof MockAdapter>;
  let fetch: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    resetUpstreamCache();
    service = new MockAdapter(frontendService);
    fetch = vi.spyOn(globalThis, "fetch");
  });
  afterEach(() => {
    service.restore();
    fetch.mockRestore();
    vi.unstubAllEnvs();
  });

  it("come from the backend, as a firm's do, even when the frontend service serves listings", async () => {
    vi.stubEnv("FRONTEND_SERVICE_URL", SERVICE);
    fetch.mockImplementation(async () => json({ data: [], result_sale: 219, result_rent: 37 }));
    const res = await listings(`broker_id=${BROKER}&purpose=rent&page=2`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ sale: 219, rent: 37, total: 37, page: 2, perPage: 9, pageCount: 5 });
    const [url, init] = fetch.mock.calls[0] as [string, RequestInit];
    expect(url).toContain(`/v1/admin/inventory/Listing/mobile/all?broker_id=${BROKER}`);
    expect(JSON.parse(String(init.body))).toEqual({ page: 2, pageSize: 9, property_purpose: "rent" });
    expect((await listings("firm_id=67f0e8445817e6ef8d80f822&purpose=sale")).status).toBe(200);
    expect(service.history.get).toHaveLength(0);
  });

  it("maps legacy availability fields for firm listing cards", async () => {
    fetch.mockImplementation(async () => json({
      data: [
        { _id: "listing1", commercial_details: { property_purpose: "sale", availability_means: { _id: "659302fcd10433fa2dbb7c8a" }, available_from: "2027-01-15T00:00:00Z" } },
        { _id: "listing2", commercial_details: { property_purpose: "sale", availablility_status: "000000000000000000000000", availability_status: { name: "Coming Soon" } } },
      ],
      result_sale: 2,
      result_rent: 0,
    }));
    const response = await listings("firm_id=67f0e8445817e6ef8d80f822");
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ items: [
      { availability: "Available", availableFrom: "2027-01-15T00:00:00Z" },
      { availability: "Coming Soon" },
    ] });
  });
});

describe("the realtor finder's firms (/api/brokers)", () => {
  let fetch: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    resetUpstreamCache();
    fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async () => json({ data: [], broker_count: 0 }));
  });
  afterEach(() => fetch.mockRestore());
  const firms = (query: string) => directoryRoute(new Request(`http://localhost/api/brokers?${query}`, { method: "POST", body: "{}" }));
  const sentUrl = () => new URL(String(fetch.mock.calls[0][0]));

  it("asks for the chosen city's firms (office there or live listings there), in the backend's spelling", async () => {
    expect((await firms("page=1&pageSize=6&city=Bengaluru")).status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(sentUrl().pathname).toMatch(/\/brokers\/filter\/web$/);
    expect(Object.fromEntries(sentUrl().searchParams)).toEqual({ page: "1", pageSize: "6", city: "Bangalore", cityMatch: "listings" });
  });

  it("is a different request for a different city", async () => {
    await firms("page=1&pageSize=6&city=Gurugram");
    await firms("page=1&pageSize=6&city=Mumbai");
    expect(fetch.mock.calls.map((c: unknown[]) => new URL(String(c[0])).searchParams.get("city"))).toEqual(["Gurugram", "Mumbai"]);
  });
});

describe("the realtor finder's filter options (/api/brokers/options, performance audit PERF-06)", () => {
  const firm = (id: string, specialization: string, subRegion: string, language: string, salutation: string) => ({
    _id: id,
    general_information: { firm_name: `Firm ${id}`, specialization: [{ label: specialization }], allSubRegions: [{ label: subRegion }] },
    managers: [{ _id: `${id}-person`, fname: "Asha", salutation, language: [{ label: language }] }],
  });
  let fetch: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    resetUpstreamCache();
    resetDirectoryOptions();
    resetSearchLimits();
    // Two pages: the options must come from every firm, not just the first page.
    fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const page = new URL(String(input)).searchParams.get("page");
      return json(page === "1" ? { data: [firm("f1", "Residential", "Powai", "Hindi", "Mr.")], broker_count: 2 } : { data: [firm("f2", "Commercial", "Andheri", "Gujrati", "Ms.")], broker_count: 2 });
    });
  });
  afterEach(() => {
    fetch.mockRestore();
    vi.unstubAllEnvs();
  });
  const options = (query: string, headers: Record<string, string> = {}) => directoryOptionsRoute(new Request(`http://localhost/api/brokers/options?${query}`, { headers }));

  it("builds the options from every firm in the city, as the finder did in the browser", async () => {
    const response = await options("city=Mumbai");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ locations: ["Andheri", "Powai"], specializations: ["Commercial", "Residential"], languages: ["Gujarati", "Hindi"], genders: ["Male", "Female"] });
    expect(fetch.mock.calls.map((c: unknown[]) => new URL(String(c[0])).searchParams.get("page"))).toEqual(["1", "2"]);
    expect(new URL(String(fetch.mock.calls[0][0])).searchParams.get("pageSize")).toBe("100");
  });

  it("reads a city's firms once and reuses its options; another city is read on its own", async () => {
    await options("city=Mumbai");
    await options("city=Mumbai");
    expect(fetch).toHaveBeenCalledTimes(2);
    await options("city=Pune");
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it("doesn't keep a failure: the next visitor tries again", async () => {
    fetch.mockImplementationOnce(async () => json({ message: "down" }, 500));
    expect((await options("city=Mumbai")).ok).toBe(false);
    expect((await options("city=Mumbai")).status).toBe(200);
  });

  it("gives each visitor a per-minute allowance", async () => {
    vi.stubEnv("LEAD_TRUST_PROXY", "true");
    const visitor = { "x-forwarded-for": "203.0.113.9" };
    for (let i = 0; i < 120; i++) await options("city=Mumbai", visitor);
    expect((await options("city=Mumbai", visitor)).status).toBe(429);
  });
});
