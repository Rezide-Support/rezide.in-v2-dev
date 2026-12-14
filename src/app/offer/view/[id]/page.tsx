import type { Metadata } from "next";
import { Suspense } from "react";
import { OfferDocument, OfferLoading } from "@/features/offers/offer-document";

export const metadata: Metadata = {
  title: "Offer Details",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

async function Document({ params }: Pick<PageProps<"/offer/view/[id]">, "params">) {
  const { id } = await params;
  return <OfferDocument key={id} id={id} />;
}

export default function OfferPage({ params }: PageProps<"/offer/view/[id]">) {
  return <Suspense fallback={<OfferLoading />}><Document params={params} /></Suspense>;
}
