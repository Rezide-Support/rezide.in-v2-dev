import { api } from "@/lib/api/client";
import { BACKEND_ID_PATTERN } from "@/lib/ids";
import { sharedCache } from "@/lib/shared-cache";

/**
 * Whether a project has sale or rental transactions is the same for every visitor (no session is
 * forwarded to the backend), so one answer per project and kind is shared for this long instead of
 * asking the backend on every guest's listing view (performance audit PERF-16). Failures aren't kept.
 */
const SUMMARY_TTL_MS = 10 * 60_000;
/** Projects × kinds kept; least recently used dropped first. */
const summaries = sharedCache("projectTransactionSummary.v1", 2000);

/** Asks the backend whether the project has at least one transaction of this kind. */
async function hasTransactions(id: string, kind: "sale" | "rent"): Promise<boolean> {
  const { data } = await api.post<{
    result_count?: number;
    data?: unknown[];
  }>(
    "/transaction/filter",
    {
      projectIds: [id],
      transaction_type: kind === "rent" ? "Rental" : "Sale",
    },
    { params: { page: 1, pageSize: 1 } },
  );
  return Number(data.result_count) > 0 || (Array.isArray(data.data) && data.data.length > 0);
}

/** Guests learn whether the section exists, never receive transaction rows. */
export async function GET(
  request: Request,
  { params }: RouteContext<"/api/projects/[id]/transaction-summary">,
) {
  const { id } = await params;
  const kind = new URL(request.url).searchParams.get("kind");
  if (!BACKEND_ID_PATTERN.test(id) || !["sale", "rent"].includes(kind ?? ""))
    return Response.json(
      { message: "Invalid transaction request." },
      { status: 400 },
    );
  try {
    const type = kind === "rent" ? "rent" : "sale";
    return Response.json(
      { hasTransactions: await summaries.get(`${id}|${type}`, SUMMARY_TTL_MS, () => hasTransactions(id, type)) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return Response.json(
      { message: "Transaction availability couldn't be checked." },
      { status: 502 },
    );
  }
}
