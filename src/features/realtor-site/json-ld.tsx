import { jsonLdScript } from "@/lib/seo";

/** Structured data for search and answer engines; not shown. */
export const JsonLd = ({ data }: { data: unknown }) => <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(data) }} />;
