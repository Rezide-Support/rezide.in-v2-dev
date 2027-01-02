import { AiR } from "@/features/realtor-site/ai-r";
import { FaqSection } from "@/features/realtor-site/faq-list";
import { AI_R_FAQS } from "@/features/realtor-site/faqs";
import { JsonLd } from "@/features/realtor-site/json-ld";
import { realtorMetadata, type RealtorPageMeta } from "@/features/realtor-site/metadata";
import { REALTOR_PATHS } from "@/features/realtor-site/paths";
import { agentsJsonLd, pageJsonLd } from "@/features/realtor-site/seo";

const META: RealtorPageMeta = {
  title: "Ai-R: AI Agents for Real Estate Brokers",
  description: "Meet Ai-R, 11 ready-to-use AI agents for real-estate brokers. They list properties, qualify leads, match buyers, suggest prices and manage site visits.",
  path: REALTOR_PATHS.aiR,
};
export const metadata = realtorMetadata(META);

export default function AiRPage() {
  return (
    <>
      <JsonLd data={pageJsonLd({ ...META, faqs: AI_R_FAQS, extra: [agentsJsonLd()] })} />
      <AiR />
      <FaqSection items={AI_R_FAQS} title="Questions about Ai-R" />
    </>
  );
}
