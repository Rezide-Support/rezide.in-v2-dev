import { JsonLd } from "@/features/realtor-site/json-ld";
import { LegalPage } from "@/features/realtor-site/legal-page";
import { realtorMetadata, type RealtorPageMeta } from "@/features/realtor-site/metadata";
import { REALTOR_PATHS } from "@/features/realtor-site/paths";
import { pageJsonLd } from "@/features/realtor-site/seo";

const META: RealtorPageMeta = {
  title: "Privacy Policy for Realtors",
  description: "Read the Privacy Policy for real-estate brokers using Rezide: the version in force, when it took effect, and every earlier version to download.",
  path: REALTOR_PATHS.privacy,
};
export const metadata = realtorMetadata(META);

export default function PrivacyPage() {
  return (
    <>
      <JsonLd data={pageJsonLd(META)} />
      <LegalPage type="privacy" />
    </>
  );
}
