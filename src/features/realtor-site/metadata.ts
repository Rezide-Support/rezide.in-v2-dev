import type { Metadata } from "next";
import { SITE_NAME } from "@/lib/site";

const IMAGE = { url: "/images/realtor-corner/share.jpg", width: 1200, height: 630, alt: "Rezide: CRM and AI agents for real-estate brokers" };

export type RealtorPageMeta = { title: string; description: string; path: string };

/** Title, description, canonical address and link preview of a realtor page. */
export function realtorMetadata({ title, description, path }: RealtorPageMeta): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    // Lets results and AI answers quote the page in full and show its large image.
    robots: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 },
    openGraph: { title: `${title} · ${SITE_NAME}`, description, url: path, siteName: SITE_NAME, type: "website", locale: "en_IN", images: [IMAGE] },
    twitter: { card: "summary_large_image", title: `${title} · ${SITE_NAME}`, description, images: [IMAGE] },
  };
}
