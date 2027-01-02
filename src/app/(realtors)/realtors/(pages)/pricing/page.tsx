import { connection } from "next/server";
import { Suspense } from "react";
import { SplitFaqSection } from "@/features/realtor-site/faq-list";
import { pricingFaqs } from "@/features/realtor-site/faqs";
import { JsonLd } from "@/features/realtor-site/json-ld";
import { realtorMetadata, type RealtorPageMeta } from "@/features/realtor-site/metadata";
import { REALTOR_PATHS } from "@/features/realtor-site/paths";
import { CLASSIC_FALLBACK, type ClassicPrices } from "@/features/realtor-site/plan-prices";
import { Pricing } from "@/features/realtor-site/pricing";
import { getClassicPrices } from "@/features/realtor-site/public-plans";
import { appJsonLd, pageJsonLd } from "@/features/realtor-site/seo";

const META: RealtorPageMeta = {
  title: "Real Estate CRM Pricing: Free, Classic & Custom Plans",
  description: "Compare Rezide plans for real-estate brokers: Free for one user, Classic for growing teams and Custom for large firms, with special rates for NAR-India members.",
  path: REALTOR_PATHS.pricing,
};
export const metadata = realtorMetadata(META);

function Plans({ prices }: { prices: ClassicPrices }) {
  return (
    <>
      <Pricing prices={prices} />
      <SplitFaqSection items={pricingFaqs(prices)} title="Pricing questions" />
    </>
  );
}

async function LivePlans() {
  // Read when asked for, not during the build, so an outage then can't fix old prices into the page.
  await connection();
  const prices = (await getClassicPrices()) ?? CLASSIC_FALLBACK;
  return (
    <>
      <JsonLd data={pageJsonLd({ ...META, faqs: pricingFaqs(prices), extra: [appJsonLd(prices)] })} />
      <Plans prices={prices} />
    </>
  );
}

export default function PricingPage() {
  return (
    <Suspense fallback={<Plans prices={CLASSIC_FALLBACK} />}>
      <LivePlans />
    </Suspense>
  );
}
