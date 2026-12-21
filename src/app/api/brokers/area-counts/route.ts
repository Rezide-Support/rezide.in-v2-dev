import { z } from "zod";
import { BACKEND_ID_PATTERN } from "@/lib/ids";
import { ProxyError, upstream } from "@/lib/api/rezide-upstream";

const KINDS = ["sub-region", "locality", "project"] as const;
const BODY_KEY: Record<(typeof KINDS)[number], string> = { "sub-region": "sub_region", locality: "localities", project: "projects" };
/** How long a firm's area counts are shared by every visitor: each is an aggregation over all its listings. */
const TTL_SECONDS = 300;

const areaInput = z.object({
  kind: z.enum(KINDS),
  names: z.array(z.string().max(300)).max(2000),
});
const id = z.string().regex(BACKEND_ID_PATTERN);
const input = z.union([areaInput.extend({ firmId: id }), areaInput.extend({ brokerId: id })]);

/**
 * POST /api/brokers/area-counts { firmId, kind, names }: how many of a firm's listings are in each
 * of its areas (rezide.in's POST /brokers/{kind}/count/{firmId}). Through this server, so one
 * firm's counts are computed once every few minutes, not by every visitor's browser.
 */
export async function POST(request: Request) {
  let parsed: z.infer<typeof input>;
  try {
    parsed = input.parse(await request.json());
  } catch {
    return Response.json({ message: "Invalid request." }, { status: 400 });
  }
  const { kind, names } = parsed;
  const targetId = "brokerId" in parsed ? parsed.brokerId : parsed.firmId;
  const type = "brokerId" in parsed ? "broker_id" : "firm_id";
  try {
    const raw = await upstream(`/brokers/${kind}/count/${encodeURIComponent(targetId)}`, { type, [BODY_KEY[kind]]: names }, TTL_SECONDS);
    const rows = Array.isArray((raw as { data?: unknown }).data) ? ((raw as { data: { _id?: string; listing_count?: number }[] }).data) : [];
    return Response.json({ data: rows.map((r) => ({ _id: r._id, listing_count: r.listing_count })) }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json({ message: "Couldn't load the area counts." }, { status: error instanceof ProxyError ? error.status : 502 });
  }
}
