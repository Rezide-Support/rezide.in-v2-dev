import { z } from "zod";
import { SITE_URL } from "@/lib/site";
import { indianMobile } from "@/lib/validation";
import { anyMobile, splitMobile } from "./mobile";
import { REALTOR_PATHS } from "./paths";

/* The three realtor forms: one endpoint (POST /api/realtor-corner/enquiry), told apart by `type`. */

const fullName = z.string().trim().min(2, "Full name must be at least 2 characters.").max(100, "Full name must be 100 characters or fewer.");
const email = z.string().trim().max(254, "Email address must be 254 characters or fewer.").email("Enter a valid email address.");
const optional = (max: number, label: string) => z.string().trim().max(max, `${label} must be ${max} characters or fewer.`);

export const callbackSchema = z.object({
  fullName,
  mobile: indianMobile,
  email: email.or(z.literal("")),
  firmName: optional(100, "Firm name"),
  message: optional(500, "Message"),
});
export type CallbackValues = z.infer<typeof callbackSchema>;

export const TEAM_SIZES = ["1", "2-5", "6-10", "11-20", "21-50", "50+"] as const;

export const firmDetailsSchema = z.object({
  fullName,
  mobile: anyMobile,
  email,
  firmName: z.string().trim().min(1, "Enter your firm name.").max(100, "Firm name must be 100 characters or fewer."),
  teamSize: z.string().refine((v) => (TEAM_SIZES as readonly string[]).includes(v), "Select your team size."),
  city: z.string().trim().min(1, "Select your city.").max(100),
});
export type FirmDetailsValues = z.infer<typeof firmDetailsSchema>;

const tag = z.string().max(200).optional();
const utm = z.object({ utm_source: tag, utm_medium: tag, utm_campaign: tag, utm_term: tag, utm_content: tag }).optional();
export const realtorEnquirySchema = z.discriminatedUnion("type", [
  callbackSchema.extend({ type: z.literal("callback"), utm }),
  firmDetailsSchema.extend({ type: z.literal("demo"), utm }),
  firmDetailsSchema.extend({ type: z.literal("sales"), utm }),
]);
export type RealtorEnquiry = z.infer<typeof realtorEnquirySchema>;

/** The body the backend's POST /lead/developer-contact saves as a website enquiry (Core Admin → Support → Demo & callback). */
export function realtorEnquiryPayload(enquiry: RealtorEnquiry) {
  const common = { fullName: enquiry.fullName, mobile: enquiry.mobile, email: enquiry.email, utm: enquiry.utm };
  if (enquiry.type === "callback") {
    return { ...common, type: "listRealtors", realtorName: enquiry.firmName, notes: enquiry.message, source: "rezide.in realtor callback form", pageUrl: `${SITE_URL}${REALTOR_PATHS.home}` };
  }
  const { countryCode, national } = splitMobile(enquiry.mobile);
  const firm = { ...common, mobile: national, countryCode, firmName: enquiry.firmName, teamSize: enquiry.teamSize, city: enquiry.city };
  return enquiry.type === "demo"
    // As on Broker Corner: the form only opens once the number's OTP is verified.
    ? { ...firm, type: "demo", phoneVerified: true, source: "rezide.in schedule demo", pageUrl: `${SITE_URL}${REALTOR_PATHS.demo}` }
    : { ...firm, type: "sales", source: "rezide.in contact sales", pageUrl: `${SITE_URL}${REALTOR_PATHS.sales}` };
}
