import { FaqSection } from "@/features/realtor-site/faq-list";
import { SALES_FAQS } from "@/features/realtor-site/faqs";
import { FirmRequest } from "@/features/realtor-site/firm-request";
import { JsonLd } from "@/features/realtor-site/json-ld";
import { realtorMetadata, type RealtorPageMeta } from "@/features/realtor-site/metadata";
import { REALTOR_PATHS } from "@/features/realtor-site/paths";
import { pageJsonLd } from "@/features/realtor-site/seo";

const META: RealtorPageMeta = {
  title: "Contact Sales: Custom CRM Plans for Large Firms",
  description: "Talk to Rezide about a custom plan for your real-estate firm: pooled AI credits, integrations set up with support and a dedicated account manager.",
  path: REALTOR_PATHS.sales,
};
export const metadata = realtorMetadata(META);

export default function ContactSalesPage() {
  return (
    <>
      <JsonLd data={pageJsonLd({ ...META, type: "ContactPage", faqs: SALES_FAQS })} />
      <FirmRequest kind="sales" intro="Get a custom Rezide plan for your firm, with pooled AI credits, integrations and a dedicated account manager. Verify your mobile and our team will call you.">
        <FaqSection items={SALES_FAQS} className="mt-14 px-0 pb-6 sm:px-0" />
      </FirmRequest>
    </>
  );
}
