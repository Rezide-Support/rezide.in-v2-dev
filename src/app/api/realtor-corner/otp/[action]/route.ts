import { z } from "zod";
import { sameSiteOrigins } from "@/lib/api/client-ip";
import { apiOrigin } from "@/lib/api/origins";
import { anyMobile, otpDigits } from "@/features/realtor-site/mobile";
import { otpCode } from "@/lib/validation";

const BODY = {
  send: z.object({ mobileNumber: anyMobile }),
  resend: z.object({ mobileNumber: anyMobile }),
  verify: z.object({ mobileNumber: anyMobile, otp: otpCode }),
};
type AuthReply = { success?: boolean; message?: string; errors?: { code?: string; message?: string }[]; data?: { resendInSeconds?: number } };

const OTHER_COUNTRY = "We can’t send a code to this country yet. Please use an Indian mobile number.";

const fail = (message: string, status: number) => Response.json({ success: false, message }, { status });

/**
 * The mobile check of Schedule demo and Contact sales: Broker Corner's own OTP API (auth service, /auth/otp/send, /resend
 * and /verify), which takes no calls from other sites' pages. A correct code also signs a known broker in, so its reply
 * (tokens, cookies, profile) stays here: the page only learns that the number is verified.
 */
export async function POST(request: Request, { params }: { params: Promise<{ action: string }> }) {
  const { action } = await params;
  if (action !== "send" && action !== "resend" && action !== "verify") return fail("Not found.", 404);
  const origin = request.headers.get("origin");
  if ((origin && !sameSiteOrigins(request).has(origin)) || request.headers.get("sec-fetch-site") === "cross-site") return fail("This request is not allowed.", 403);
  if (!request.headers.get("content-type")?.includes("application/json")) return fail("Send a JSON request.", 415);

  const parsed = BODY[action].safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Please check the number.", 422);

  const mobileNumber = otpDigits(parsed.data.mobileNumber);
  if (!mobileNumber) return fail(OTHER_COUNTRY, 422);

  // The service limits OTPs per visitor address: pass it on, as Broker Corner's proxy does, or all visitors share one limit.
  const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json" };
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) headers["X-Forwarded-For"] = forwarded;

  try {
    const response = await fetch(`${apiOrigin()}/api/v1/auth/otp/${action}`, {
      method: "POST",
      headers,
      body: JSON.stringify({ ...parsed.data, mobileNumber }),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    const reply = (await response.json()) as AuthReply;
    if (reply.errors?.[0]?.code === "INVALID_MOBILE_COUNTRY") return fail(OTHER_COUNTRY, 422);
    if (!response.ok || reply.success === false) {
      // The detail ("Please wait 30 seconds before resend") says more than the title ("Too many requests").
      const known = response.status >= 400 && response.status < 500;
      return fail((known && (reply.errors?.[0]?.message || reply.message)) || "Something went wrong. Please try again.", known ? response.status : 502);
    }
    return Response.json({ success: true, ...(action === "verify" ? {} : { resendInSeconds: reply.data?.resendInSeconds ?? 30 }) });
  } catch {
    return fail("Something went wrong. Please try again.", 502);
  }
}
