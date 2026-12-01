import { Suspense } from "react";
import type { Metadata } from "next";
import { ListingFileViewer } from "@/features/properties/detail/listing-file-viewer";
import { listingFileIdsFromSegment } from "@/services/public-listing-files";

export const metadata: Metadata = { title: "Listing comparison", robots: { index: false, follow: false } };

async function ComparisonContent({ params }: { params: Promise<{ ids: string }> }) {
  const { ids } = await params;
  return <ListingFileViewer key={ids} kind="listing-comparison" ids={listingFileIdsFromSegment(ids)} />;
}

export default function Page({ params }: { params: Promise<{ ids: string }> }) {
  return <Suspense fallback={<p>Preparing…</p>}><ComparisonContent params={params} /></Suspense>;
}
