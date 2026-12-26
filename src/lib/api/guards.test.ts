import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { guardLead, resetLeadLimits } = await import("./lead-guard");
const { guardSearch, resetSearchLimits } = await import("./search-guard");

const lead = (headers: Record<string, string> = {}, url = "http://localhost:3000/api/realtors/contact") =>
  new Request(url, { method: "POST", headers: { "content-type": "application/json", origin: new URL(url).origin, ...headers } });
const search = (headers: Record<string, string> = {}) => new Request("http://localhost:3000/api/search?q=x", { headers });
const times = (n: number, run: () => void) => { for (let i = 0; i < n; i++) run(); };

describe("lead and search limits (incident review FE-11)", () => {
  beforeEach(() => {
    resetLeadLimits();
    resetSearchLimits();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("doesn't put every unknown visitor in one 5-enquiry bucket", () => {
    vi.stubEnv("LEAD_TRUST_PROXY", "");
    // Before FE-11 the 6th enquiry from anyone on the site was refused.
    times(20, () => guardLead(lead()));
    // The overall per-process cap still applies.
    times(80, () => guardLead(lead()));
    expect(() => guardLead(lead())).toThrow(/Too many enquiries/);
  });

  it("limits each known visitor separately behind a trusted proxy", () => {
    vi.stubEnv("LEAD_TRUST_PROXY", "true");
    times(5, () => guardLead(lead({ "x-forwarded-for": "203.0.113.1" })));
    expect(() => guardLead(lead({ "x-forwarded-for": "203.0.113.1" }))).toThrow(/Too many enquiries/);
    expect(() => guardLead(lead({ "x-forwarded-for": "203.0.113.2" }))).not.toThrow();
  });

  it("accepts the public site origin behind a proxy that ends HTTPS", () => {
    // The server sees its internal address; the browser sends the public origin
    // (NEXT_PUBLIC_SITE_URL, which defaults to https://rezide.in).
    const request = lead({ origin: "https://rezide.in" }, "http://10.0.0.5:3051/api/realtors/contact");
    expect(() => guardLead(request)).not.toThrow();
  });

  it("still refuses other sites", () => {
    expect(() => guardLead(lead({ origin: "https://evil.example" }))).toThrow(/not allowed/);
    expect(() => guardLead(lead({ "sec-fetch-site": "cross-site" }))).toThrow(/not allowed/);
  });

  it("doesn't put every unknown visitor in one 120-search bucket", () => {
    vi.stubEnv("LEAD_TRUST_PROXY", "");
    times(500, () => guardSearch(search()));
    expect(() => guardSearch(search())).not.toThrow();
  });

  it("keeps the per-visitor search limit behind a trusted proxy", () => {
    vi.stubEnv("LEAD_TRUST_PROXY", "true");
    times(120, () => guardSearch(search({ "x-forwarded-for": "203.0.113.1" })));
    expect(() => guardSearch(search({ "x-forwarded-for": "203.0.113.1" }))).toThrow(/Too many searches/);
    expect(() => guardSearch(search({ "x-forwarded-for": "203.0.113.2" }))).not.toThrow();
  });

  it("gives a scoped route its own allowance (performance audit PERF-01)", () => {
    vi.stubEnv("LEAD_TRUST_PROXY", "true");
    const visitor = { "x-forwarded-for": "203.0.113.1" };
    times(120, () => guardSearch(search(visitor), Date.now(), "facets"));
    expect(() => guardSearch(search(visitor), Date.now(), "facets")).toThrow(/Too many searches/);
    // The visitor's suggestion searches are untouched by the filter counts.
    expect(() => guardSearch(search(visitor))).not.toThrow();
  });

  it("gives the groups and map list routes their own allowances (performance audit PERF-02)", async () => {
    vi.stubEnv("LEAD_TRUST_PROXY", "true");
    const visitor = { "x-forwarded-for": "203.0.113.2" };
    const { GET: groups } = await import("@/app/api/properties/groups/route");
    const { GET: properties } = await import("@/app/api/properties/route");
    times(120, () => guardSearch(search(visitor), Date.now(), "groups"));
    // Checked before any listing is loaded, so no backend is needed here.
    const blocked = await groups(new Request("http://localhost/api/properties/groups?groupBy=locality", { headers: visitor }));
    expect(blocked.status).toBe(429);
    times(120, () => guardSearch(search(visitor), Date.now(), "map-list"));
    const blockedMap = await properties(new Request("http://localhost/api/properties?bbox=72.85,19.05,72.95,19.2", { headers: visitor }));
    expect(blockedMap.status).toBe(429);
    // Each allowance is separate: the visitor's suggestion searches still work.
    expect(() => guardSearch(search(visitor))).not.toThrow();
  });

  it("limits the firm, agent, realtor search and listing count routes, each on its own (performance audit PERF-47)", async () => {
    vi.stubEnv("LEAD_TRUST_PROXY", "true");
    const visitor = { "x-forwarded-for": "203.0.113.3" };
    const { GET: firm } = await import("@/app/api/firms/[id]/route");
    const { GET: agent } = await import("@/app/api/firms/[id]/agents/[agent]/route");
    const { GET: realtors } = await import("@/app/api/realtors/route");
    const { POST: counts } = await import("@/app/api/listings/all/route");
    for (const scope of ["firm", "firm-agent", "realtors", "listing-counts"]) times(120, () => guardSearch(search(visitor), Date.now(), scope));
    // Checked before the directory or any listing is loaded, so no backend is needed here.
    const blocked = await Promise.all([
      firm(new Request("http://localhost/api/firms/f1", { headers: visitor }), { params: Promise.resolve({ id: "f1" }) }),
      agent(new Request("http://localhost/api/firms/f1/agents/a1", { headers: visitor }), { params: Promise.resolve({ id: "f1", agent: "a1" }) }),
      realtors(new Request("http://localhost/api/realtors?city=Mumbai", { headers: visitor })),
      counts(new Request("http://localhost/api/listings/all?firm_id=f1", { method: "POST", headers: visitor })),
    ]);
    expect(blocked.map((r) => r.status)).toEqual([429, 429, 429, 429]);
    // Each allowance is separate: another visitor, and this visitor's other limits, are untouched.
    expect(() => guardSearch(search({ "x-forwarded-for": "203.0.113.4" }), Date.now(), "firm")).not.toThrow();
    expect(() => guardSearch(search(visitor), Date.now(), "groups")).not.toThrow();
    expect(() => guardSearch(search(visitor))).not.toThrow();
  });
});
