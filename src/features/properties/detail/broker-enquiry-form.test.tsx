import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { BrokerEnquiryForm } from "./broker-enquiry-form";
import { AgentCard } from "./agent-card";
import { REALTORS } from "@/mocks/fixtures/realtors";
import { PLACEHOLDER_IMAGE } from "@/services/property-mapper";

const mocks = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("@/stores/session", () => ({ useSession: () => ({ session: null }) }));
// Test the enquiry flow independently of the country's large Radix option list.
vi.mock("@/components/common/country-code-select", () => ({
  COUNTRIES: [{ iso2: "in", dialCode: "91" }],
  dialCodeOf: () => "91",
  CountryCodeSelect: () => <span>+91</span>,
}));
vi.mock("@/services/mutations", async original => ({ ...await original<typeof import("@/services/mutations")>(), sendBrokerEnquiry: mocks.send }));
const listing = { id: "listing-id", firmId: "firm-id", brokerId: "agent-id", name: "Example listing", path: "/properties/listing-id" };
// Braces matter: a function returned from beforeEach runs as cleanup, and mockReset() returns the mock itself, so
// the mock would be called once more after each test (an unhandled rejection in the failure test).
beforeEach(() => { mocks.send.mockReset(); });

it("shows the broker's initials in the enquiry card when the photo is a listing placeholder", () => {
  render(<AgentCard realtor={{ ...REALTORS[0], name: "Madhu Ganeriwala", photo: PLACEHOLDER_IMAGE }} propertyId={listing.id} />);
  expect(screen.getByLabelText("Madhu Ganeriwala: no photo")).toHaveTextContent("MG");
});

async function fillAndSubmit() {
  fireEvent.change(screen.getByPlaceholderText("Full name"), { target: { value: "Asha Rao" } });
  fireEvent.change(screen.getByPlaceholderText("10-digit mobile number"), { target: { value: "9820012345" } });
  fireEvent.submit(screen.getByRole("button", { name: "Submit" }).closest("form")!);
}

it("submits a guest enquiry and restores the form without another request", async () => {
  mocks.send.mockResolvedValue({ message: "Thanks" });
  render(<BrokerEnquiryForm listing={listing} defaultIntent="I'm interested" />);
  await fillAndSubmit();
  await screen.findByRole("button", { name: "Send another request" });
  expect(mocks.send).toHaveBeenCalledWith({ name: "Asha Rao", phone: "+919820012345", firmId: "firm-id", brokerId: "agent-id", listingId: "listing-id", enquiryType: "I'm interested" });
  expect(screen.getByText("Thank you for your request. The broker will contact you shortly.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Send another request" }));
  expect(screen.getByPlaceholderText("Full name")).toHaveValue("Asha Rao");
  expect(screen.getByText("Select interest")).toBeInTheDocument();
  expect(mocks.send).toHaveBeenCalledOnce();
});

it("keeps entered values on a failed submission", async () => {
  mocks.send.mockRejectedValue(new Error("Please try again."));
  render(<BrokerEnquiryForm listing={listing} defaultIntent="Please contact me" />);
  await fillAndSubmit();
  expect(await screen.findByRole("alert")).toHaveTextContent("Please try again.");
  await waitFor(() => expect(mocks.send).toHaveBeenCalledOnce());
  expect(screen.getByPlaceholderText("Full name")).toHaveValue("Asha Rao");
  expect(screen.queryByRole("button", { name: "Send another request" })).toBeNull();
});

it("does not send enquiries with missing recipient details", async () => {
  render(<BrokerEnquiryForm listing={{ ...listing, brokerId: "" }} defaultIntent="Please contact me" />);
  await fillAndSubmit();
  await screen.findByText("Broker details are unavailable right now. Please try again.");
  expect(mocks.send).not.toHaveBeenCalled();
});
