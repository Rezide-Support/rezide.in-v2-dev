import { currentCampaign } from "./campaign";
import type { RealtorEnquiry } from "./enquiry";

type WithoutUtm<T> = T extends unknown ? Omit<T, "utm"> : never;

/** Sends a realtor form, with the campaign the visitor came from. Throws an Error whose message can be shown. */
export async function sendRealtorEnquiry(enquiry: WithoutUtm<RealtorEnquiry>) {
  const failed = "Unable to submit right now. Please try again.";
  const response = await fetch("/api/realtor-corner/enquiry", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...enquiry, utm: currentCampaign().utm }),
  }).catch(() => {
    throw new Error(failed);
  });
  const result = (await response.json().catch(() => null)) as { success?: boolean; message?: string } | null;
  if (!response.ok || result?.success !== true) throw new Error(result?.message || failed);
}
