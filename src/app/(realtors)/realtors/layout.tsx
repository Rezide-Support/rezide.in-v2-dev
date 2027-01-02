import type { ReactNode } from "react";
import { CampaignKeeper } from "@/features/realtor-site/broker-link";
import { ZanooChat } from "@/features/realtor-site/zanoo-chat";

/** The public pages for realtors, moved from brokers.rezide.in: outside (site), so without the property header and city picker. */
export default function RealtorsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <CampaignKeeper />
      {children}
      <ZanooChat />
    </>
  );
}
