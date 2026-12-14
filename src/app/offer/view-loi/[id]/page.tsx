import type { Metadata } from "next";
import { Suspense } from "react";
import { OfferDocument, OfferLoading } from "@/features/offers/offer-document";

export const metadata: Metadata = {
  title: "Offer Details",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

async function Document({ params }: Pick<PageProps<"/offer/view-loi/[id]">, "params">) {
  const { id } = await params;
  return <OfferDocument key={id} id={id} loi />;
}

export default function OfferLoiPage({ params }: PageProps<"/offer/view-loi/[id]">) {
  return <Suspense fallback={<OfferLoading />}><Document params={params} /></Suspense>;
}
