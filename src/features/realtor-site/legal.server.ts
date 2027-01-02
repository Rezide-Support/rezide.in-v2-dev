import "server-only";
import { apiOrigin, publicApiOrigin } from "@/lib/api/origins";

/* Terms and Privacy for realtors: every published version, from the auth service Broker Corner's own /legal pages read. */

export type LegalType = "terms" | "privacy";
export type LegalVersion = { id: string; label: string; summary: string; effectiveAt: string; fileName: string; viewUrl: string; downloadUrl: string };
type Raw = { id: string; label?: string; version: number; summary?: string; effectiveAt: string; fileName?: string; viewPath: string; downloadPath: string; viewUrl: string | null; downloadUrl: string | null };

const AUTH = "/api/v1/auth";

/** Newest first; the first is in force. Throws when the service can't be read. */
export async function getLegalVersions(type: LegalType): Promise<LegalVersion[]> {
  const response = await fetch(`${apiOrigin()}${AUTH}/legal/${type}/versions`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`Legal versions: ${response.status}`);
  const body = (await response.json()) as { data?: { versions?: Raw[] } };
  const link = (absolute: string | null, path: string) => absolute || `${publicApiOrigin()}${AUTH}${path}`;
  return (body.data?.versions ?? []).map((v) => ({
    id: v.id,
    label: v.label || `Version ${v.version}`,
    summary: v.summary ?? "",
    effectiveAt: v.effectiveAt,
    fileName: v.fileName ?? "",
    viewUrl: link(v.viewUrl, v.viewPath),
    downloadUrl: link(v.downloadUrl, v.downloadPath),
  }));
}
