import { z } from "zod";
import { personalNameText } from "@/lib/validation";

const name = (label: string) => personalNameText.min(2, label + " must have at least 2 characters.").max(50, label + " must have at most 50 characters.");
const letterOrDigit = /[\p{L}\p{Nd}]/u;
export const ownerEnquirySchema = z.object({
  first_name: name("Full name"),
  mobile: z.string().regex(/^[0-9]{10}$/, "Enter a 10-digit mobile number."),
  email: z.string().trim().email("Enter a valid email address."),
  locality: z.string().trim().min(2, "Enter a locality with at least 2 characters.")
    .regex(letterOrDigit, "Locality must include at least one letter or digit."),
  project_name: z.string().trim().min(2, "Enter a project name with at least 2 characters.")
    .regex(letterOrDigit, "Project name must include at least one letter or digit."),
  flat_no: z.string().trim().min(1, "Enter the flat number.")
    .regex(letterOrDigit, "Flat number must include at least one letter or digit."),
  looking: z.enum(["sell", "rent"], { message: "Select sell or rent." }),
});
export type OwnerEnquiryValues = z.infer<typeof ownerEnquirySchema>;
export const ownerEnquiryPayload = (values: OwnerEnquiryValues) => ({
  type: "listProperty", firstname: values.first_name.trim(), fullName: values.first_name.trim(), mobile: values.mobile, email: values.email, locality: values.locality, projectName: values.project_name, flatNo: values.flat_no,
  lookingFor: values.looking === "sell" ? "List property for sale" : "List property for rent",
  source: "Rezide.in property listing form",
});
