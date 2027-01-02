import "server-only";
import { isIP } from "node:net";
import { SITE_URL } from "@/lib/site";

/*
 * Who is asking, for the lead and search limits (./lead-guard.ts, ./search-guard.ts).
 *
 * X-Forwarded-For can be forged by anyone, so it is trusted only when LEAD_TRUST_PROXY=true,
 * set when a load balancer in front of this app overwrites it with the real client address.
 * Without it the visitor is unknown, and the limits must not lump every visitor into one bucket
 * (that made "5 enquiries per 10 minutes" apply to the whole site, incident review FE-11).
 */

const WARNED = Symbol.for("rezide.clientIp.warned");
const flags = globalThis as typeof globalThis & { [WARNED]?: true };

/** The visitor's IP address, or undefined when it can't be trusted (LEAD_TRUST_PROXY unset). */
export function clientIp(request: Request): string | undefined {
  if (process.env.LEAD_TRUST_PROXY !== "true") {
    if (process.env.NODE_ENV === "production" && !flags[WARNED]) {
      flags[WARNED] = true;
      console.warn("LEAD_TRUST_PROXY is not set: per-visitor enquiry and search limits are off; only the overall limits apply.");
    }
    return undefined;
  }
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0].trim();
  return forwarded && isIP(forwarded) ? forwarded : undefined;
}

/**
 * The origins a same-site form post may come from: the address this server sees, and the public
 * site address (NEXT_PUBLIC_SITE_URL). Behind a load balancer that ends HTTPS the server can see
 * an internal address (http://10.0.0.5:3051) while the browser sends Origin: https://rezide.in.
 */
export function sameSiteOrigins(request: Request): Set<string> {
  const origins = new Set([new URL(request.url).origin]);
  try {
    const site = new URL(SITE_URL);
    origins.add(site.origin);
    // The site answers on both rezide.in and www.rezide.in: accept whichever one the visitor is on.
    // (Only www used to be refused, so every enquiry form on www.rezide.in answered 403.)
    site.hostname = site.hostname.startsWith("www.") ? site.hostname.slice(4) : `www.${site.hostname}`;
    origins.add(site.origin);
  } catch {
    // A malformed NEXT_PUBLIC_SITE_URL: only the server's own address is accepted.
  }
  return origins;
}
