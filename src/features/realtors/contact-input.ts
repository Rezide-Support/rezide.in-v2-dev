import { BACKEND_ID_PATTERN } from "@/lib/ids";
import { personalNameText } from "@/lib/validation";
import { z } from "zod";

export const realtorInvitationName = z.string().trim()
  .min(2, "Enter at least 2 characters.")
  .max(100, "Enter a realtor or firm name with 100 characters or fewer.")
  .regex(/^[\p{L}\p{Nd}]/u, "Start the realtor or firm name with a letter or number.");

export const REALTOR_CONTACT_NAME_LIMIT = 60;
export const REALTOR_CONTACT_NAME_LIMIT_MESSAGE = "Enter a name with 60 characters or fewer.";

export const realtorContactInput = z.object({
  firmId: z.string().regex(BACKEND_ID_PATTERN, "A valid firm is required."),
  source: z.literal("rezide"),
  name: personalNameText.min(2, "Enter at least 2 characters.").max(REALTOR_CONTACT_NAME_LIMIT, REALTOR_CONTACT_NAME_LIMIT_MESSAGE),
  mobile: z.string().regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit mobile number."),
  email: z.email("Enter a valid email.").max(254),
  looking: z.enum(["buy", "rent-in", "sell", "lease out"]),
  propertyType: z.enum(["home", "office", "industrial", "retail", "land"]),
  remark: z.string().trim().min(1, "Select how the realtor can help you.").max(1000),
});

export type RealtorContactInput = z.infer<typeof realtorContactInput>;
