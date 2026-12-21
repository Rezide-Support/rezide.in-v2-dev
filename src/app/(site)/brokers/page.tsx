import type { Metadata } from "next";
import { Suspense } from "react";
import { RealtorFinder } from "@/features/realtors/realtor-finder";
import { RealtorHero } from "@/features/realtors/realtor-hero";
import { RealtorSearchCard, RealtorSearchCardFallback } from "@/features/realtors/realtor-search";

// Previous /brokers/[firmName] page, retained as a comment while the directory owns /brokers:
// import { Suspense } from "react";
// import { DetailSkeleton } from "@/components/common/detail-skeleton";
// import { LiveRealtorProfile } from "@/features/realtors/live-profile";
// import { decodeDirectorySegment } from "@/features/realtors/directory-model";
// async function FirmData({ params }: { params: Promise<{ firmName: string }> }) {
//   const { firmName } = await params;
//   return <LiveRealtorProfile firmName={decodeDirectorySegment(firmName)} />;
// }
// export default function BrokerPage({ params }: { params: Promise<{ firmName: string }> }) {
//   return <Suspense fallback={<DetailSkeleton />}><FirmData params={params} /></Suspense>;
// }

export const metadata: Metadata = {
  title: "Find a realtor",
  description: "Search RERA-registered realtors and firms by name, specialization, locality and language.",
};

export default function RealtorsPage() {
  return (
    <div>
      <RealtorHero
        search={
          <Suspense fallback={<RealtorSearchCardFallback />}>
            <RealtorSearchCard />
          </Suspense>
        }
      />
      <div className="md:max-lg:[zoom:0.9] lg:max-[1439.98px]:[zoom:0.85] min-[1440px]:max-[1599.98px]:[zoom:0.92]">
        <Suspense fallback={<div className="h-[400px]" aria-busy="true" />}>
          <RealtorFinder />
        </Suspense>
      </div>
    </div>
  );
}
