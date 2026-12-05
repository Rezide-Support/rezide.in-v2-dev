import { BACKEND_ID_PATTERN } from "@/lib/ids";

export type ListingFileKind = "listing-brochure" | "listing-comparison" | "project-comparison" | "project-brochure";
export type PublicListingFile = { viewUrl: string | null; downloadUrl: string; fileName?: string };
export class PublicFileError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message); }
}

/** Dynamic route params can retain encoded commas in this Next.js version. */
export function listingFileIdsFromSegment(segment: string): string[] {
  try {
    return decodeURIComponent(segment).split(",");
  } catch {
    return [];
  }
}

export function validListingFileIds(kind: ListingFileKind, ids: string[]) {
  return ids.every(id => BACKEND_ID_PATTERN.test(id)) && new Set(ids).size === ids.length &&
    (kind.endsWith("brochure") ? ids.length === 1 : ids.length >= 2 && ids.length <= 4);
}

export function listingFileHref(kind: ListingFileKind, ids: string[]) {
  return kind === "listing-brochure"
    ? `/brochure/listing/${encodeURIComponent(ids[0])}`
    : kind === "project-comparison" ? `/compare/projects/${ids.map(encodeURIComponent).join(",")}`
    : kind === "project-brochure" ? "" : `/compare/listings/${ids.map(encodeURIComponent).join(",")}`;
}

/** Public PDF API: deliberately bypasses Axios, auth hooks and credentials. */
export async function getPublicListingFile(kind: ListingFileKind, ids: string[], signal?: AbortSignal, timeoutMs = 60_000): Promise<PublicListingFile> {
  if (!validListingFileIds(kind, ids)) throw new Error("This link isn't valid.");
  const url = `https://api.rezide.in/v1/pdf/public/${kind}?ids=${encodeURIComponent(ids.join(","))}`;
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener("abort", abort, { once: true });
  if (signal?.aborted) controller.abort();
  const timeout = setTimeout(abort, timeoutMs);
  try {
    for (;;) {
      const response = await fetch(url, { signal: controller.signal, credentials: "omit", cache: "no-store" });
      const body = await response.json().catch(() => ({}));
      if (response.status === 200) {
        if ((kind === "project-brochure" ? body.viewUrl !== null : typeof body.viewUrl !== "string") || typeof body.downloadUrl !== "string") throw new Error("Something went wrong. Please try again.");
        return body;
      }
      if (response.status !== 202) throw new PublicFileError(body.message || "Something went wrong. Please try again.", response.status, body.code);
      const seconds = Number(body.retryAfterSeconds ?? 3);
      await new Promise<void>((resolve, reject) => {
        const cancel = () => { clearTimeout(timer); reject(new DOMException("Aborted", "AbortError")); };
        const timer = setTimeout(() => { controller.signal.removeEventListener("abort", cancel); resolve(); }, (Number.isFinite(seconds) && seconds > 0 ? seconds : 3) * 1000);
        controller.signal.addEventListener("abort", cancel, { once: true });
        if (controller.signal.aborted) cancel();
      });
    }
  } catch (error) {
    if (controller.signal.aborted && !signal?.aborted) throw new Error("This is taking longer than usual. Please try again.");
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abort);
  }
}
