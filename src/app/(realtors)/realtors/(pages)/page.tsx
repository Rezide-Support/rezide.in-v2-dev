import { HOME_FAQS } from "@/features/realtor-site/faqs";
import { JsonLd } from "@/features/realtor-site/json-ld";
import { realtorMetadata, type RealtorPageMeta } from "@/features/realtor-site/metadata";
import { REALTOR_PATHS } from "@/features/realtor-site/paths";
import { CLASSIC_FALLBACK } from "@/features/realtor-site/plan-prices";
import { appJsonLd, pageJsonLd } from "@/features/realtor-site/seo";
import { WhyRezide } from "@/features/realtor-site/why-rezide";

const META: RealtorPageMeta = {
  title: "Real Estate CRM & AI Agents for Brokers in India",
  description: "Rezide gives real-estate brokers in India a CRM, ready-to-use AI agents, a verified property database and co-broking matches. Start free on app or desktop.",
  path: REALTOR_PATHS.home,
};
export const metadata = realtorMetadata(META);

export default function RealtorHomePage() {
  return (
    <>
      <JsonLd data={pageJsonLd({ ...META, faqs: HOME_FAQS, extra: [appJsonLd(CLASSIC_FALLBACK)] })} />
      <WhyRezide />
    </>
  );
}
