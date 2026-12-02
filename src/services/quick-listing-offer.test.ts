import MockAdapter from "axios-mock-adapter";
import { afterEach, describe, expect, it } from "vitest";
import { api } from "@/lib/api/client";
import { publicApiOrigin } from "@/lib/api/origins";
import { sendQuickListingOffer, sendQuickListingVisit } from "./mutations";
import { listingEnquiryReference } from "./property-mapper";

const backend = new MockAdapter(api);
afterEach(() => backend.reset());
const url = `${publicApiOrigin()}/v1/contact/form`;
const input = { name: "Asha Rao", phone: "9820012345", firmId: "firm", brokerId: "agent", listingId: "listing", enquiryType: "I want to make an offer for B-103, Project" };
describe("quick listing offer API", () => {
  it("posts a visit's full message as both enquiryType and notes without booking fields", async () => {
    backend.onPost(url).reply(200, { message: "Sent" });
    const message = "Asha Rao wants to visit on 05 Dec 2026 at 1:00 PM for B-103, Project. Please contact them.";
    await sendQuickListingVisit({ ...input, enquiryType: message, notes: message });
    expect(JSON.parse(backend.history.post[0].data)).toEqual({ name: input.name, phone: input.phone, firm_id: input.firmId, brokerId: input.brokerId, listing_id: input.listingId, enquiryType: message, notes: message });
  });
  it("posts only the reference contact fields to the public endpoint", async () => {
    backend.onPost(url).reply(200, { message: "Sent" });
    await expect(sendQuickListingOffer(input)).resolves.toEqual({ message: "Sent" });
    expect(backend.history.post[0].url).toBe(url);
    expect(JSON.parse(backend.history.post[0].data)).toEqual({ name: "Asha Rao", phone: "9820012345", firm_id: "firm", brokerId: "agent", listing_id: "listing", enquiryType: input.enquiryType });
  });
  it("does not treat HTTP 202 as submitted", async () => {
    backend.onPost(url).reply(202, {});
    await expect(sendQuickListingOffer(input)).rejects.toThrow();
  });
  it("normalizes option objects and numbers in listing references", () => {
    expect(listingEnquiryReference({ tower: { label: " B " }, unit_no: { value: 103 }, project_name: "Project" })).toBe("B-103, Project");
    expect(listingEnquiryReference({ tower: { name: "A" }, unit_no: 0 })).toBe("A-0");
    expect(listingEnquiryReference(undefined)).toBe("");
  });
});
