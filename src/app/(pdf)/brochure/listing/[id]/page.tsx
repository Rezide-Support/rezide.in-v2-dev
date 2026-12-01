import { Suspense } from "react";
import type { Metadata } from "next";
import { ListingFileViewer } from "@/features/properties/detail/listing-file-viewer";

export const metadata: Metadata = { title: "Listing brochure", robots: { index: false, follow: false } };

async function BrochureContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ListingFileViewer key={id} kind="listing-brochure" ids={[id]} />;
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Suspense fallback={<p>Preparing…</p>}><BrochureContent params={params} /></Suspense>;
}
