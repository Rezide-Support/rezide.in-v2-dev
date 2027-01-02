import { Suspense, type ReactNode } from "react";
import { RealtorFooter } from "@/features/realtor-site/realtor-footer";
import { RealtorHeader, RealtorHeaderBar } from "@/features/realtor-site/realtor-header";

export default function RealtorPagesLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <Suspense fallback={<RealtorHeaderBar pathname="" />}>
        <RealtorHeader />
      </Suspense>
      <main id="main" className="flex min-w-0 flex-1 flex-col bg-white text-black">{children}</main>
      <RealtorFooter />
    </>
  );
}
