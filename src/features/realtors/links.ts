import type { Firm, Realtor } from "@/types/models";

/* URL builders for realtor firm and agent pages. */

/** Firm page: /brokers/<firmSlug>. */
export const firmHref = (f: Pick<Firm, "id">) => `/brokers/${encodeURIComponent(f.id)}`;

/** Agent page: /brokers/<firmSlug>/<agentSlug>. */
export const realtorHref = (r: Pick<Realtor, "firmId" | "slug">) =>
  `/brokers/${encodeURIComponent(r.firmId)}/${encodeURIComponent(r.slug)}`;

/** Firm page of a realtor, from the realtor alone. */
export const realtorFirmHref = (r: Pick<Realtor, "firmId">) => firmHref({ id: r.firmId });

