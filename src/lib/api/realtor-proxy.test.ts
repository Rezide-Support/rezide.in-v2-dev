import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { directoryRoute, firmListingsRoute, personProfileRoute, resetPersonCache } = await import("./realtor-proxy");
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
  const card = {
    id: "6b11120cd14272239401e07c", listingCode: "3EUOXPAC", title: "MIO SOLACE - 1101, Mio Solace", category: "home", purpose: "sale", unitType: "Apartment",
    price: { amount: 73500000, hidden: false, ratePerSqft: 63417, deposit: null }, area: { value: 1159, type: "Total Usable Area" }, bhk: "3 BHK",
    bathrooms: 3, balconies: 3, parkings: 2, furnishing: "Semi Furnished", facing: "E", images: [{ label: null, key: "img1" }], photoSource: "listing",
    media: { photo: true, video: true, vrTour: false }, availability: { status: "Available", availableFrom: null },
    location: { city: "Mumbai", locality: "Khar West", localityName: "Pali Hill", label: null, coordinates: null }, project: null, projectName: "Mio Solace",
    realtor: { brokerId: BROKER, firmId: "67f0e8445817e6ef8d80f822", firmName: "AssetPro", name: "Gautam Rao", firstName: "Gautam", photoKey: "logo1", since: "1994", languages: ["Hindi"], maskedPhone: "+9198210XXXXX" },
    listedAt: null, updatedAt: null,
  };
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

  it("come from the frontend service when it serves listings, with each card's realtor", async () => {
    vi.stubEnv("FRONTEND_SERVICE_URL", SERVICE);
    service.onGet(`${SERVICE}/v2/customers/listings`).reply((config) => {
      expect(config.params).toEqual({ broker_id: BROKER, purpose: "rent", page: 2, perPage: 9 });
      return [200, { data: [{ ...card, purpose: "rent" }], meta: { page: 2, perPage: 9, total: 35, pageCount: 4 }, counts: { sale: 224, rent: 35 } }];
    });
    const res = await listings(`broker_id=${BROKER}&purpose=rent&page=2`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ sale: 224, rent: 35, total: 35, page: 2, perPage: 9, pageCount: 4 });
    expect(body.items[0]).toMatchObject({ id: card.id, intent: "rent", realtorId: BROKER, realtorFirm: "AssetPro", realtorProfile: { name: "Gautam Rao", since: "1994", languages: ["Hindi"], maskedPhone: "+9198210XXXXX" } });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("a firm's listings, and everything without the service, still come from the backend", async () => {
    fetch.mockImplementation(async () => json({ data: [], result_sale: 0, result_rent: 0 }));
    vi.stubEnv("FRONTEND_SERVICE_URL", SERVICE);
    expect((await listings("firm_id=67f0e8445817e6ef8d80f822&purpose=sale")).status).toBe(200);
    vi.stubEnv("FRONTEND_SERVICE_URL", "");
    expect((await listings(`broker_id=${BROKER}&purpose=sale`)).status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(service.history.get).toHaveLength(0);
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
