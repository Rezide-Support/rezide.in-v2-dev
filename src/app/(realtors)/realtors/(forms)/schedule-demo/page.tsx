import { FaqSection } from "@/features/realtor-site/faq-list";
import { DEMO_FAQS } from "@/features/realtor-site/faqs";
import { FirmRequest } from "@/features/realtor-site/firm-request";
import { JsonLd } from "@/features/realtor-site/json-ld";
import { realtorMetadata, type RealtorPageMeta } from "@/features/realtor-site/metadata";
import { REALTOR_PATHS } from "@/features/realtor-site/paths";
import { pageJsonLd } from "@/features/realtor-site/seo";

const META: RealtorPageMeta = {
  title: "Book a Demo of the Real Estate Broker CRM",
  description: "See Rezide live: book a demo of the CRM, Ai-R agents, property listing and co-broking tools built for real-estate brokers in India.",
  path: REALTOR_PATHS.demo,
};
export const metadata = realtorMetadata(META);

export default function ScheduleDemoPage() {
  return (
    <>
      <JsonLd data={pageJsonLd({ ...META, type: "ContactPage", faqs: DEMO_FAQS })} />
      <FirmRequest kind="demo" intro="Book a live demo of Rezide, the CRM and AI platform for real-estate brokers. Verify your mobile, share your firm’s details and pick a time.">
        <FaqSection items={DEMO_FAQS} className="mt-14 px-0 pb-6 sm:px-0" />
      </FirmRequest>
    </>
  );
}
