type Value = string | number | null;
type Person = { fname?: string; lname?: string; salutation?: { label?: string } | null; firmname?: string };
type Address = { full?: string; locality?: string; city?: string; pincode?: Value };

export type Offer = {
  owners?: ({ contact_id?: Person | null } | null)[];
  tenant?: Person | null;
  listing_broker_data?: Person | null;
  listing_broker_firmname?: string;
  tenant_broker_data?: Person | null;
  broker_data?: Person | null;
  broker_firmname?: string;
  project_unit_id?: { listing_details?: {
    unit_no?: { tower_name?: Value; unit?: Value };
    project?: { general_information?: { project_name?: string }; locality_and_address?: { address?: Address } };
    bhk?: { name?: string };
    area?: Value;
    no_of_parkings?: Value;
  } };
  lease_type?: string;
  rent_start_date?: string;
  contract_period?: Value;
  lock_in_period?: Value;
  notice_period?: Value;
  monthly_due_date?: Value;
  rent_escalation?: ({ month?: Value; rent?: Value } | null)[];
  security_deposit?: Value;
  requests?: (string | null)[];
  company?: {
    name?: string; type?: string; address?: Address; pan?: string; gstin?: { gst_number?: string };
    contact_person_details?: { name?: string; phone?: Value; email?: string };
  };
  personal?: { tenant_details?: ({
    details?: { salutation?: string; firstname?: string; lastname?: string; marital_status?: string };
    occupation?: { status?: string; company_name?: string; company_type?: string; linkedin?: string };
  } | null)[] };
  use_of_premise?: { occupancy_type?: string; no_of_occupants?: Value; pets?: string | boolean; pet_details?: string };
  occupant_details?: ({ name?: string; dob?: string; relationship?: string; type?: string; pan?: string; document_input?: Value } | null)[];
};

const offerFields: readonly (keyof Offer)[] = [
  "owners", "tenant", "listing_broker_data", "listing_broker_firmname", "tenant_broker_data", "broker_data", "broker_firmname",
  "project_unit_id", "lease_type", "rent_start_date", "contract_period", "lock_in_period", "notice_period", "monthly_due_date",
  "rent_escalation", "security_deposit", "requests", "company", "personal", "use_of_premise", "occupant_details",
];

/** Use the site's existing same-origin admin rewrite, including the browser's session cookies. */
export async function fetchOffer(id: string, signal: AbortSignal): Promise<Offer | null> {
  if (id === "" || id === "." || id === "..") return null;
  const response = await fetch(`/v1/admin/offer/${encodeURIComponent(id)}?utm_source=web`, {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    signal,
  });
  if ([401, 403, 404, 410, 204].includes(response.status)) return null;
  if (!response.ok) throw new Error("Offer request failed");
  const data = await response.json();
  if (!data || typeof data !== "object" || Array.isArray(data) || !offerFields.some(key => Object.hasOwn(data, key))) return null;
  return data as Offer;
}

const small = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const tens = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
const units = [[10_000_000, "Crore"], [100_000, "Lakh"], [1_000, "Thousand"], [100, "Hundred"]] as const;

function numberInWords(number: number): string {
  const unit = units.find(([size]) => number >= size);
  if (!unit) return number < 20 ? small[number] : [tens[Math.floor(number / 10)], number % 10 ? small[number % 10] : ""].filter(Boolean).join("-");
  const [size, name] = unit;
  const remainder = number % size;
  const suffix = remainder ? `${remainder < 100 ? " and " : " "}${numberInWords(remainder)}` : "";
  return `${numberInWords(Math.floor(number / size))} ${name}${suffix}`;
}

export function depositInWords(amount: number) {
  if (amount < 0 || amount > 999_999_999) return undefined;
  const paise = Math.round(amount * 100);
  return `${numberInWords(Math.floor(paise / 100))}${paise % 100 ? ` and ${numberInWords(paise % 100)} paise` : ""} only`;
}
