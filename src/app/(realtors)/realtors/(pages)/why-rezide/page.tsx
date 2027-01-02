import { realtorMetadata } from "@/features/realtor-site/metadata";
import { REALTOR_PATHS } from "@/features/realtor-site/paths";
import { WhyRezide } from "@/features/realtor-site/why-rezide";

// The same page as /realtors, which is the address search engines should keep.
export const metadata = realtorMetadata({
  title: "Why Rezide",
  description: "Why realtors run their business on Rezide: an AI team, a verified property database, co-broking matches and one CRM for every client and visit.",
  path: REALTOR_PATHS.home,
});

export default function WhyRezidePage() {
  return <WhyRezide />;
}
