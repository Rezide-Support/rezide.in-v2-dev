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
});
