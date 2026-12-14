import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OfferDocument } from "./offer-document";
import { fetchOffer } from "./offer-data";

const id = "synthetic-offer";
const fixture = {
  owners: [{ contact_id: { salutation: { label: "Ms." }, fname: "Demo", lname: "Owner" } }],
  listing_broker_firmname: "Example Listing Realty",
  tenant: { fname: "Demo", lname: "Tenant" },
  tenant_broker_data: { fname: "Demo", lname: "Agent", firmname: "Example Tenant Realty" },
  broker_data: { fname: "Backup", lname: "Agent" },
  broker_firmname: "Fallback Realty",
  project_unit_id: { listing_details: {
    unit_no: { tower_name: "A", unit: "101" },
    project: { general_information: { project_name: "Example Heights" }, locality_and_address: { address: { locality: "Powai", city: "Mumbai", pincode: "400076" } } },
    bhk: { name: "2 BHK" }, area: 850, no_of_parkings: 1,
  } },
  lease_type: "company",
  contract_period: "18 months",
  monthly_due_date: 5,
  rent_escalation: [{ rent: 125000 }, { rent: 140000 }],
  security_deposit: 500000,
  requests: ["Provide a parking pass"],
  company: { name: "Example Company", address: { full: "1 Example Road" }, contact_person_details: { name: "Example Contact" } },
  use_of_premise: { pets: "true", pet_details: "One cat" },
  occupant_details: [{ name: "Demo Occupant", dob: "2000-01-02", pan: "SYNTHETIC PAN", document_input: "SYNTHETIC ID" }],
};

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

function openPage(loi = false) {
  window.history.replaceState(null, "", `/offer/${loi ? "view-loi" : "view"}/${id}?utm_source=ignored`);
  return render(<OfferDocument id={id} loi={loi} />);
}

describe("offer deep links", () => {
  it.each([false, true])("renders the legacy document for LOI=%s and sends the exact bodyless POST", async (loi) => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(fixture));
    openPage(loi);
    expect(screen.getByRole("status", { name: "Loading offer" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "OFFER DETAILS" })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(`/v1/admin/offer/${id}?utm_source=web`, {
      method: "POST", credentials: "same-origin", cache: "no-store", signal: expect.any(AbortSignal),
    });
    expect(screen.getAllByRole("heading", { level: 2 }).map(node => node.textContent)).toEqual([
      "I. PARTIES INVOLVED", "II. COMMERCIALS", "III. LICENSEE REQUESTS", "IV. LICENSEE DETAILS",
      ...(loi ? ["V. OCCUPANT DETAILS", "VI. SIGNATURES"] : []),
    ]);
    for (const value of ["Ms. Demo Owner", "Example Tenant Realty", "A-101, Example Heights", "850 sq. ft Carpet area", "Provide a parking pass", "Example Company", "Example Contact", "One cat"]) {
      expect(screen.getByText(value)).toBeInTheDocument();
    }
    expect(screen.getByText(/INR 5,00,000.*Five Lakh only/)).toBeInTheDocument();
    expect(screen.getByText(loi ? "5th of every month" : "5th", { exact: false })).toBeInTheDocument();
    expect(screen.getByText(loi ? "Rs. 1,25,000/-" : "Rs. 125000/-", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("Month 13 - 18:")).toBeInTheDocument();
    if (loi) {
      expect(screen.getByText("SYNTHETIC ID", { exact: false })).toBeInTheDocument();
      const signatures = screen.getByRole("table", { name: "Signatures" });
      expect(within(signatures).getAllByRole("cell")[1]).toBeEmptyDOMElement();
    } else {
      expect(screen.queryByText("SYNTHETIC ID", { exact: false })).not.toBeInTheDocument();
      expect(screen.queryByRole("table")).not.toBeInTheDocument();
    }
  });

  it("supports individual details and missing optional sections", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({
      broker_data: fixture.broker_data, broker_firmname: fixture.broker_firmname,
      personal: { tenant_details: [{ details: { firstname: "Example", lastname: "Licensee" } }] },
    }));
    openPage(true);
    expect(await screen.findByText("Example Licensee", { exact: false })).toBeInTheDocument();
    expect(screen.getByText("Fallback Realty")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /LICENSEE REQUESTS|OCCUPANT DETAILS|SIGNATURES/ })).not.toBeInTheDocument();
  });

  it.each([200, 403, 404])("shows the empty document when HTTP %s supplies no offer", async (status) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({}, { status }));
    openPage();
    expect(await screen.findByRole("heading", { name: "OFFER DETAILS" })).toBeInTheDocument();
    expect(screen.getByText("Licensor", { exact: true })).toBeInTheDocument();
  });

  it.each([false, true])("preserves the document layout after HTTP 500 for LOI=%s", async (loi) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 500 }));
    openPage(loi);
    expect(screen.getByRole("status", { name: "Loading offer" })).toBeInTheDocument();
    expect(await screen.findByRole("heading", { name: "OFFER DETAILS" })).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "Loading offer" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 2 }).map(node => node.textContent)).toEqual([
      "I. PARTIES INVOLVED", "II. COMMERCIALS", "IV. LICENSEE DETAILS",
    ]);
    expect(screen.getByText("3. Car Parking")).toBeInTheDocument();
    expect(screen.getByText("INR /- ()")).toBeInTheDocument();
    expect(screen.getByText("Config:").parentElement).toHaveTextContent("Config: NA");
    expect(screen.queryByText(/undefined/)).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    await expect(fetchOffer(id, new AbortController().signal)).rejects.toThrow("Offer request failed");
  });

  it("encodes the offer ID as a single path component", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json({}));
    await fetchOffer("offer?token=1 #", new AbortController().signal);
    expect(fetchMock.mock.calls[0][0]).toBe("/v1/admin/offer/offer%3Ftoken%3D1%20%23?utm_source=web");
  });
});
