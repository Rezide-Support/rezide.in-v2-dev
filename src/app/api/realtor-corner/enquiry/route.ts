import { realtorEnquiryPayload, realtorEnquirySchema } from "@/features/realtor-site/enquiry";
import { guardLead } from "@/lib/api/lead-guard";
import { ProxyError, upstream } from "@/lib/api/rezide-upstream";

/** Where Broker Corner's Schedule demo and Contact sales save their requests. */
const FIRM_REQUEST_URL = "https://admin.api.rezide.in/v1/admin/lead/developer-contact";

const FAILED = "Unable to submit right now. Please try again.";

async function saveFirmRequest(payload: unknown): Promise<unknown> {
  const response = await fetch(FIRM_REQUEST_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(payload),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const reply = (await response.json().catch(() => null)) as { message?: string } | null;
  if (!response.ok) throw new ProxyError(reply?.message || FAILED, response.status);
  return reply ?? {};
}

/** Callback, demo and sales requests from the realtor pages. */
export async function POST(request: Request) {
  try {
    guardLead(request);
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ message: "Invalid form data." }, { status: 400 });
    }
    const parsed = realtorEnquirySchema.safeParse(body);
    if (!parsed.success) return Response.json({ message: parsed.error.issues[0]?.message ?? "Please check the form fields." }, { status: 422 });
    const payload = realtorEnquiryPayload(parsed.data);
    const result = (await (parsed.data.type === "callback" ? upstream("/lead/developer-contact", payload) : saveFirmRequest(payload))) as { success?: boolean; status?: unknown };
    if (result.success === false || result.status === false || result.status === "error") return Response.json({ message: FAILED }, { status: 502 });
    return Response.json({ success: true });
  } catch (error) {
    const known = error instanceof ProxyError;
    return Response.json({ message: known && error.status < 500 ? error.message : FAILED }, { status: known ? error.status : 502 });
  }
}
