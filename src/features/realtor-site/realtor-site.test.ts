// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/realtor-corner/enquiry/route";
import { POST as OTP } from "@/app/api/realtor-corner/otp/[action]/route";
import { resetLeadLimits } from "@/lib/api/lead-guard";
import { upstream } from "@/lib/api/rezide-upstream";
import { calendlyEmbedUrl } from "./calendly";
import { brokerUrl, campaignFromSearch, currentCampaign, rememberCampaign } from "./campaign";
import { matchCities } from "./city-field";
import { youtubeEmbed } from "./learning";
import { REALTOR_PATHS, isRealtorNavActive } from "./paths";
import { classicPrices } from "./plan-prices";

vi.mock("@/lib/api/rezide-upstream", async (original) => ({ ...(await original<typeof import("@/lib/api/rezide-upstream")>()), upstream: vi.fn() }));
const backend = vi.mocked(upstream);

const send = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request("http://localhost/api/realtor-corner/enquiry", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) }));
const network = vi.fn<typeof fetch>();
const reply = (body: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers });
const otp = (action: string, body: unknown, headers: Record<string, string> = {}) =>
  OTP(new Request(`http://localhost/api/realtor-corner/otp/${action}`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) }), { params: Promise.resolve({ action }) });
const firm = { fullName: "Asha Rao", mobile: "9876543210", email: "asha@example.com", firmName: "Rao Realty", teamSize: "11-20", city: "Mumbai" };

beforeEach(() => {
  resetLeadLimits();
  backend.mockReset().mockResolvedValue({ success: true });
  network.mockReset().mockImplementation(async () => reply({ success: true }));
  vi.stubGlobal("fetch", network);
  localStorage.clear();
  window.history.replaceState(null, "", "/realtors");
});

afterEach(() => vi.unstubAllGlobals());

describe("realtor enquiries", () => {
  it("saves a callback as Broker Corner's form did, naming this site as the source", async () => {
    const response = await send({ type: "callback", fullName: "Asha Rao", mobile: "9876543210", email: "", firmName: "Rao Realty", message: "Call me", utm: { utm_source: "meta" } });
    expect(response.status).toBe(200);
    expect(backend).toHaveBeenCalledWith("/lead/developer-contact", expect.objectContaining({ type: "listRealtors", realtorName: "Rao Realty", notes: "Call me", source: "rezide.in realtor callback form", utm: { utm_source: "meta" } }));
  });

  it.each([["demo", true], ["sales", undefined]])("saves a %s request where Broker Corner saves it", async (type, phoneVerified) => {
    expect((await send({ type, ...firm })).status).toBe(200);
    expect(network.mock.calls[0][0]).toBe("https://admin.api.rezide.in/v1/admin/lead/developer-contact");
    const payload = JSON.parse(String(network.mock.calls[0][1]?.body)) as Record<string, unknown>;
    expect(payload).toMatchObject({ ...firm, type });
    expect(payload.phoneVerified).toBe(phoneVerified);
  });

  it("refuses bad details and other sites without calling the backend", async () => {
    expect((await send({ type: "sales", ...firm, teamSize: "12" })).status).toBe(422);
    expect((await send({ type: "other", ...firm })).status).toBe(422);
    expect((await send({ type: "sales", ...firm }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect(backend).not.toHaveBeenCalled();
    expect(network).not.toHaveBeenCalled();
  });

  it("reports a failure the backend answers with 200", async () => {
    network.mockImplementation(async () => reply({ success: false }));
    expect((await send({ type: "demo", ...firm })).status).toBe(502);
  });
});

describe("mobile check", () => {
  it("uses Broker Corner's OTP API and passes the visitor's address on", async () => {
    network.mockImplementation(async () => reply({ success: true, data: { resendInSeconds: 45 } }));
    const response = await otp("send", { mobileNumber: "9876543210" }, { "x-forwarded-for": "203.0.113.7" });
    expect(await response.json()).toEqual({ success: true, resendInSeconds: 45 });
    const [url, init] = network.mock.calls[0];
    expect(url).toBe("https://api.rezide.in/api/v1/auth/otp/send");
    expect(JSON.parse(String(init?.body))).toEqual({ mobileNumber: "9876543210" });
    expect(init?.headers).toMatchObject({ "X-Forwarded-For": "203.0.113.7" });
  });

  it("keeps the sign-in a correct code returns away from the page", async () => {
    network.mockImplementation(async () => reply({ success: true, data: { accessToken: "secret", user: { id: "1" } } }, 200, { "set-cookie": "access=secret" }));
    const response = await otp("verify", { mobileNumber: "9876543210", otp: "1234" });
    expect(await response.json()).toEqual({ success: true });
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("shows the service's reason, and refuses other sites, actions and numbers itself", async () => {
    network.mockImplementation(async () => reply({ success: false, message: "Invalid OTP", errors: [{ message: "Please enter correct OTP" }] }, 400));
    const wrong = await otp("verify", { mobileNumber: "9876543210", otp: "1234" });
    expect([wrong.status, (await wrong.json()).message]).toEqual([400, "Please enter correct OTP"]);
    network.mockClear();
    expect((await otp("send", { mobileNumber: "9876543210" }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await otp("login", { mobileNumber: "9876543210" })).status).toBe(404);
    expect((await otp("send", { mobileNumber: "12" })).status).toBe(422);
    expect(network).not.toHaveBeenCalled();
  });
});

describe("numbers of other countries", () => {
  it("sends the code and number for the OTP, but never one the service would read as Indian", async () => {
    expect((await otp("send", { mobileNumber: "+971 501234567" })).status).toBe(200);
    expect(JSON.parse(String(network.mock.calls[0][1]?.body))).toEqual({ mobileNumber: "971501234567" });
    network.mockClear();
    expect((await otp("send", { mobileNumber: "+65 81234567" })).status).toBe(422);
    expect(network).not.toHaveBeenCalled();
  });

  it("says so when the service doesn't take the country", async () => {
    network.mockImplementation(async () => reply({ success: false, message: "Validation failed", errors: [{ code: "INVALID_MOBILE_COUNTRY", message: "Please enter a valid mobile number" }] }, 422));
    expect((await (await otp("send", { mobileNumber: "+1 4155550123" })).json()).message).toMatch(/Indian mobile number/);
  });

  it("saves the country code with the request", async () => {
    expect((await send({ type: "demo", ...firm, mobile: "+971 501234567" })).status).toBe(200);
    expect(JSON.parse(String(network.mock.calls[0][1]?.body))).toMatchObject({ mobile: "501234567", countryCode: "+971" });
  });
});

describe("campaign tags", () => {
  it("puts the plan, coupon and utm tags on a link to Broker Corner", () => {
    const url = new URL(brokerUrl("https://brokers.rezide.in", "/login", { plan: "classic", cycle: undefined }, campaignFromSearch("?utm_source=meta&coupon=NEWYEAR&x=1")));
    expect(url.origin + url.pathname).toBe("https://brokers.rezide.in/login");
    expect(Object.fromEntries(url.searchParams)).toEqual({ plan: "classic", utm_source: "meta", coupon: "NEWYEAR" });
  });

  it("keeps them for later pages, a coupon for a week", () => {
    window.history.replaceState(null, "", "/realtors?utm_source=meta&coupon=NEWYEAR");
    rememberCampaign();
    window.history.replaceState(null, "", "/realtors/pricing");
    expect(currentCampaign()).toMatchObject({ utm: { utm_source: "meta" }, coupon: { code: "NEWYEAR" } });
    const later = currentCampaign(Date.now() + 8 * 24 * 60 * 60 * 1000);
    expect(later.coupon).toBeUndefined();
    expect(later.utm).toEqual({ utm_source: "meta" });
  });
});

describe("pages", () => {
  it("marks a nav item on its own pages only", () => {
    expect(isRealtorNavActive([REALTOR_PATHS.home, REALTOR_PATHS.why], REALTOR_PATHS.pricing)).toBe(false);
    expect(isRealtorNavActive([REALTOR_PATHS.learning], `${REALTOR_PATHS.learning}/abc`)).toBe(true);
  });

  it("prices Classic from the live plan, and promises a trial only when there is one", () => {
    expect(classicPrices({ code: "classic", seat_inr: 2500, yearly: { seat_inr: 24000, seat_inr_per_month: 2000, percent_off: 20 } })).toEqual({ monthly: "₹2,500", yearly: "₹2,000", yearlyTotal: "₹24,000", yearlySaving: "₹6,000", yearlyLabel: "Yearly, save 20%", description: "" });
    expect(classicPrices({ code: "classic", seat_inr: 2500, amount_inr: 500 })).toMatchObject({ yearly: null, description: "₹2,500/month per user + ₹500 flat", yearlySaving: null });
  });

  it("finds cities, embeds YouTube lessons and prefills Calendly", () => {
    expect(matchCities(["Pune", "Navi Mumbai", "Mumbai", "mumbai "], "")[0].toLowerCase()).toBe("mumbai");
    expect(matchCities(["Navi Mumbai", "Mumbai", "Pune"], "mum")).toEqual(["Mumbai", "Navi Mumbai"]);
    expect(youtubeEmbed("https://youtu.be/abcdefghijk")).toContain("/embed/abcdefghijk");
    expect(youtubeEmbed("https://cdn.rezide.in/a.mp4")).toBeNull();
    expect(new URL(calendlyEmbedUrl({ name: "Asha", email: "a@b.co", host: "rezide.in" })).searchParams.get("email")).toBe("a@b.co");
  });
});
