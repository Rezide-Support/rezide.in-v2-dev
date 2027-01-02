import { z } from "zod";
import { indianMobile } from "@/lib/validation";

/* A mobile from the sign-in field, written as sign-in does: "9876543210" for India, else "+971 501234567". */

const FOREIGN = /^\+(\d{1,4}) (\d{6,14})$/;

export const anyMobile = z.string().trim().superRefine((value, ctx) => {
  if (value.startsWith("+")) {
    if (!FOREIGN.test(value)) ctx.addIssue({ code: "custom", message: "Enter a valid mobile number." });
    return;
  }
  const parsed = indianMobile.safeParse(value);
  if (!parsed.success) ctx.addIssue({ code: "custom", message: parsed.error.issues[0].message });
});

/** "+91" and "9876543210", apart. */
export function splitMobile(mobile: string) {
  const [, dial, national] = FOREIGN.exec(mobile) ?? [];
  return dial ? { countryCode: `+${dial}`, national } : { countryCode: "+91", national: mobile };
}

export const showMobile = (mobile: string) => Object.values(splitMobile(mobile)).join(" ");

/**
 * The digits the OTP service takes: ten for India, else the country code and number. It reads any ten digits or fewer as
 * Indian, so null for a foreign number that short: the code would go to someone else's phone.
 */
export function otpDigits(mobile: string): string | null {
  const { countryCode, national } = splitMobile(mobile);
  if (countryCode === "+91") return national;
  const digits = `${countryCode.slice(1)}${national}`;
  return digits.length > 10 ? digits : null;
}
