import { AllFeatures } from "@/features/realtor-site/all-features";
import { FaqSection } from "@/features/realtor-site/faq-list";
import { FEATURE_FAQS } from "@/features/realtor-site/faqs";
import { JsonLd } from "@/features/realtor-site/json-ld";
import { realtorMetadata, type RealtorPageMeta } from "@/features/realtor-site/metadata";
import { REALTOR_PATHS } from "@/features/realtor-site/paths";
import { featuresJsonLd, pageJsonLd } from "@/features/realtor-site/seo";

const META: RealtorPageMeta = {
  title: "Real Estate Broker App Features: CRM, Listings, Visits",
  description: "See every Rezide feature for real-estate brokers: tower stack, inventory, content tools, buyer matching, WhatsApp chatbot, site visits, offers and paperwork.",
  path: REALTOR_PATHS.features,
};
export const metadata = realtorMetadata(META);

export default function AllFeaturesPage() {
  return (
    <>
      <JsonLd data={pageJsonLd({ ...META, faqs: FEATURE_FAQS, extra: [featuresJsonLd()] })} />
      <div className="mx-auto max-w-[1240px] px-4 pt-14 pb-10 text-center md:pt-20">
        <h1 className="mb-8 text-3xl font-semibold md:text-4xl">The only app you need for real-estate broking</h1>
        <p className="text-sm text-[#6d6d6d] md:text-base">Explore the features you will get with our platform. From managing contacts, scheduling and managing visits &amp; offers with clients, manage your team, and more. It’s all here.</p>
      </div>
      <AllFeatures />
      <FaqSection items={FEATURE_FAQS} />
    </>
  );
}
