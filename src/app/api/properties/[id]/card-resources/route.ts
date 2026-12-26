import { findBrochureUrl } from "@/services/brochure";
import { BACKEND_ID_PATTERN } from "@/lib/ids";
import { z } from "zod";
import { record, text } from "@/features/realtors/directory-model";
import { ProxyError, upstream } from "@/lib/api/rezide-upstream";

/** Resolve resources on explicit action, without fetching every card's full details. */
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    z.string().regex(BACKEND_ID_PATTERN).parse(id);
    const params = new URL(request.url).searchParams;
    const resource = z.enum(["broker", "brochure"]).parse(params.get("resource"));
    if (resource === "broker") {
      const listingResult = record(await upstream(`/inventory/Listing/${encodeURIComponent(id)}`, undefined, 60));
      const listing = Object.keys(record(listingResult.data)).length ? record(listingResult.data) : listingResult;
      const brokerId = z.string().regex(BACKEND_ID_PATTERN).parse(record(listing.broker_and_agent).broker_id);
      const result = record(await upstream(`/brokers/get-broker/${encodeURIComponent(brokerId)}`, undefined, 60));
      const payload = Object.keys(record(result.data)).length ? record(result.data) : result;
      const broker = record(payload.manager ?? payload.agent ?? payload);
      const rawPhone = text(broker.full_mobile_no) || text(broker.mobile_no) || text(broker.mobile) || text(broker.phone);
      let phone = rawPhone.replace(/\D/g, "");
      if (phone.length === 10) phone = `91${phone}`;
      return Response.json({ phone: /^[1-9]\d{9,14}$/.test(phone) ? phone : null }, { headers: { "Cache-Control": "no-store" } });
    }
    // Probed once and shared by every visitor (PERF-17; see src/services/brochure.ts).
    return Response.json({ url: await findBrochureUrl(id) });
  } catch (error) {
    return Response.json({ message: error instanceof ProxyError ? error.message : "This listing resource is unavailable. Please try again." }, { status: error instanceof z.ZodError ? 422 : error instanceof ProxyError ? error.status : 502 });
  }
}
