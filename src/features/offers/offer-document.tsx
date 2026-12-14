"use client";

import { useEffect, useState, type ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { formatAreaNumber, formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import { depositInWords, fetchOffer, type Offer } from "./offer-data";

const text = (value: unknown) => typeof value === "string" ? value.trim() : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
const join = (values: unknown[], separator = " ") => values.map(text).filter(Boolean).join(separator);
const list = <T,>(values?: (T | null)[]): T[] => Array.isArray(values) ? values.filter((item): item is T => item != null) : [];
const personName = (person?: Offer["tenant"], salutation = true) =>
  join([salutation ? person?.salutation?.label : "", person?.fname, person?.lname]);
const date = (value?: string) => {
  const time = Date.parse(text(value));
  return Number.isFinite(time)
    ? new Intl.DateTimeFormat("en-US", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" }).format(time)
    : "";
};
const number = (value: unknown) => text(value) ? Number(text(value).replaceAll(",", "")) : NaN;
const currency = (value: unknown) => Number.isFinite(number(value)) ? formatNumber(number(value)) : "";

function dueDate(value: unknown, loi: boolean) {
  const day = number(value);
  if (!Number.isInteger(day) || day < 1 || day > 31) return "";
  const suffix = day >= 11 && day <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" } as Record<number, string>)[day % 10] ?? "th";
  return `${day}${suffix}${loi ? " of every month" : ""}`;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="mt-5">
    <h2 className="mb-5 text-xl font-semibold">{title}</h2>
    <div className="grid gap-2">{children}</div>
  </section>;
}

function Row({ label, children, stackOnMobile = false }: { label: string; children: ReactNode; stackOnMobile?: boolean }) {
  return <div className={cn("grid grid-cols-[2fr_3fr] gap-1", stackOnMobile && "max-lg:grid-cols-1")}>
    <div className="flex items-center border border-[#d9d9d9] bg-[#f3f3f3] p-3 text-sm font-semibold md:p-4 md:text-xl">{label}</div>
    <div className="grid min-w-0 gap-2 border border-[#d9d9d9] p-3 text-sm wrap-anywhere md:p-4 md:text-base">{children}</div>
  </div>;
}

function Fact({ label, value, fallback = "NA" }: { label: string; value?: string; fallback?: string }) {
  return <p><strong>{label}:</strong> {value || fallback}</p>;
}

function Party({ label, peopleLabel, people, firm, agent }: { label: string; peopleLabel: string; people: string[]; firm?: string; agent: string }) {
  return <Row label={label}>
    <div>
      <strong>{peopleLabel}:</strong>
      {people.length > 0 && <ol className="list-inside list-decimal">{people.map((name, index) => <li key={index}>{name}</li>)}</ol>}
    </div>
    <div><strong>Represented by:</strong><p>{text(firm) || "NA"}</p></div>
    <div><strong>Agent:</strong><p>{join(["1.", agent])}</p></div>
  </Row>;
}

function Commercials({ offer, loi }: { offer: Offer; loi: boolean }) {
  const listing = offer.project_unit_id?.listing_details;
  const project = listing?.project;
  const address = project?.locality_and_address?.address;
  const apartment = join([join([listing?.unit_no?.tower_name, listing?.unit_no?.unit], "-"), project?.general_information?.project_name], ", ");
  const months = Number.parseInt(text(offer.contract_period), 10);
  const deposit = currency(offer.security_deposit);
  const words = deposit ? depositInWords(number(offer.security_deposit)) : undefined;
  return <Section title="II. COMMERCIALS">
    <Row label="2. The Premises">
      <Fact label="Apartment No" value={apartment} fallback="" />
      <Fact label="Address" value={join([address?.locality, address?.city, address?.pincode], ", ")} fallback="" />
      <Fact label="Config" value={text(listing?.bhk?.name)} />
      <Fact label="Area" value={text(listing?.area) && `${formatAreaNumber(text(listing?.area))} sq. ft Carpet area`} />
    </Row>
    <Row label="3. Car Parking"><p>{join([listing?.no_of_parkings, "Nos Covered"])}</p></Row>
    <Row label="4. Type of agreement"><p className="capitalize">{text(offer.lease_type)}</p></Row>
    <Row label="License Period">
      <Fact label="Commence/Occupation Date" value={date(offer.rent_start_date)} />
      <Fact label="License Period" value={text(offer.contract_period)} fallback="" />
      <Fact label="Lock-in Period" value={text(offer.lock_in_period)} fallback="" />
      <Fact label="Notice Period" value={text(offer.notice_period)} fallback="" />
    </Row>
    <Row label="License Fee">
      <Fact label="License Fee Due Date" value={dueDate(offer.monthly_due_date, loi)} fallback="" />
      {list(offer.rent_escalation).map((item, index) => {
        const start = index * 12 + 1;
        const range = months >= start ? `${start} - ${Math.min(start + 11, months)}` : "";
        const rent = loi ? currency(item.rent) : text(item.rent);
        return <Fact key={index} label={join(["Month", range, item.month])} value={rent && `Rs. ${rent}/-`} />;
      })}
      <div>
        <p>The License Fee includes: (to be paid by the licensor)</p>
        <ul className="list-inside list-disc"><li>Property taxes</li><li>Society maintenance charges, water charges, etc.</li></ul>
      </div>
      <div>
        <p>The License Fee excludes: (to be paid by the licensee)</p>
        <ul className="list-inside list-disc"><li>Utility charges (gas, electricity, internet, cable TV, etc. on actuals)</li><li>GST Charges if applicable</li></ul>
      </div>
    </Row>
    <Row label="Security Deposit"><p className="font-semibold">{deposit ? `INR ${deposit}/-${words ? ` (${words})` : ""}` : "INR /- ()"}</p></Row>
  </Section>;
}

function LicenseeDetails({ offer }: { offer: Offer }) {
  const company = offer.company;
  const contact = company?.contact_person_details;
  const premises = offer.use_of_premise;
  const pets = premises?.pets === "true" || premises?.pets === true;
  return <Section title="IV. LICENSEE DETAILS">
    {offer.lease_type === "company" ? <>
      <Row label="Company Details">
        <Fact label="Name" value={text(company?.name)} />
        <Fact label="Company Type" value={text(company?.type)} />
        <Fact label="Address" value={join([company?.address?.full, company?.address?.city, company?.address?.pincode], ", ")} />
        <Fact label="Pan Number" value={text(company?.pan)} />
        <Fact label="GST Number" value={text(company?.gstin?.gst_number)} />
      </Row>
      <Row label="Contact Person Details">
        <Fact label="Person Name" value={text(contact?.name)} />
        <Fact label="Person Phone" value={text(contact?.phone)} />
        <Fact label="Person Email" value={text(contact?.email)} />
      </Row>
    </> : list(offer.personal?.tenant_details).map(({ details, occupation }, index) =>
      <div key={index} className="grid gap-2">
        <h3 className="text-sm font-semibold md:text-xl">Licensee {index + 1}</h3>
        <Row label="Personal Details" stackOnMobile>
          <Fact label="Name" value={join([details?.salutation, details?.firstname, details?.lastname])} />
          <Fact label="Marital Status" value={text(details?.marital_status)} />
        </Row>
        <Row label="Occupation" stackOnMobile>
          <Fact label="Occupation Status" value={text(occupation?.status)} />
          <Fact label="Company Name" value={text(occupation?.company_name)} />
          <Fact label="Company Type" value={text(occupation?.company_type)} />
          <Fact label="LinkedIn URL" value={text(occupation?.linkedin)} />
        </Row>
      </div>,
    )}
    <Row label="Use of Premise" stackOnMobile>
      <Fact label="Occupancy Type" value={text(premises?.occupancy_type)} fallback="" />
      <Fact label="No. of Occupants" value={text(premises?.no_of_occupants)} fallback="" />
      <Fact label="Pets" value={pets ? "Yes" : "No"} />
      {pets && <Fact label="Pet Details" value={text(premises?.pet_details)} />}
    </Row>
  </Section>;
}

function OfferContent({ offer, loi }: { offer: Offer; loi: boolean }) {
  const occupants = loi ? list(offer.occupant_details) : [];
  const requests = list(offer.requests).map(text).filter(Boolean);
  const tenantBroker = offer.tenant_broker_data;
  return <main id="main" className="mx-auto w-full max-w-[1280px] px-3 py-3 text-black md:w-[calc(100%-20rem)] md:px-0">
    <h1 className="bg-black py-5 text-center text-xl font-semibold text-white md:text-2xl">OFFER DETAILS</h1>
    <Section title="I. PARTIES INVOLVED">
      <Party label="Licensor" peopleLabel="Owners" people={list(offer.owners).map(owner => personName(owner.contact_id)).filter(Boolean)} firm={offer.listing_broker_firmname} agent={personName(offer.listing_broker_data)} />
      <Party label="Licensee" peopleLabel="Prospects" people={[personName(offer.tenant)].filter(Boolean)} firm={tenantBroker ? tenantBroker.firmname : offer.broker_firmname} agent={tenantBroker ? personName(tenantBroker, false) : personName(offer.broker_data)} />
    </Section>
    <Commercials offer={offer} loi={loi} />
    {requests.length > 0 && <Section title="III. LICENSEE REQUESTS">
      {requests.map((item, index) => <Row key={index} label={`Request ${index + 1}`}><p className="font-semibold">{item}</p></Row>)}
    </Section>}
    <LicenseeDetails offer={offer} />
    {occupants.length > 0 && <>
      <Section title="V. OCCUPANT DETAILS">
        {occupants.map((occupant, index) => <div key={index} className="grid gap-2">
          <h3 className="text-sm font-semibold md:text-xl">Occupant {index + 1}</h3>
          <Row label={`Occupant ${index + 1} DETAILS`}>
            <Fact label="Name" value={text(occupant.name)} />
            <Fact label="Date of Birth" value={date(occupant.dob)} />
            <Fact label="Relationship with Tenant" value={text(occupant.relationship)} />
            <Fact label="Staying/Visiting" value={text(occupant.type)} />
            <Fact label="PAN Number" value={text(occupant.pan)} />
            <Fact label="Aadhar Card Number" value={text(occupant.document_input)} />
          </Row>
        </div>)}
      </Section>
      <Section title="VI. SIGNATURES">
        <h3 className="text-sm font-semibold md:text-xl">Occupant 1</h3>
        <table aria-label="Signatures" className="w-full table-fixed border-collapse text-sm md:text-base">
          <tbody>{occupants.map((occupant, index) => <tr key={index}>
            <th scope="row" className="w-1/3 border border-[#d9d9d9] p-2 text-left">Licensor’s Name</th>
            <td className="w-1/3 border border-[#d9d9d9] p-2 wrap-anywhere">{text(occupant.name) || "NA"}</td>
            <td className="w-1/3 border border-[#d9d9d9] p-2" />
          </tr>)}</tbody>
        </table>
      </Section>
    </>}
  </main>;
}

export function OfferLoading() {
  return <main id="main" className="grid min-h-dvh place-items-center">
    <div role="status" aria-label="Loading offer">
      <LoaderCircle className="size-8 animate-spin" aria-hidden />
    </div>
  </main>;
}

export function OfferDocument({ id, loi = false }: { id: string; loi?: boolean }) {
  const [state, setState] = useState<Offer | "loading" | null>("loading");
  useEffect(() => {
    const abort = new AbortController();
    void fetchOffer(id, abort.signal).then(
      (offer) => { if (!abort.signal.aborted) setState(offer); },
      () => { if (!abort.signal.aborted) setState(null); },
    );
    return () => abort.abort();
  }, [id]);

  if (state === "loading") return <OfferLoading />;
  return <OfferContent offer={state ?? {}} loi={loi} />;
}
