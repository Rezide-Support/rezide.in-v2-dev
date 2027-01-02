import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FaqList } from "./faq-list";
import { AI_R_FAQS, DEMO_FAQS, FEATURE_FAQS, HOME_FAQS, SALES_FAQS, pricingFaqs } from "./faqs";
import type { LearningModule } from "./learning";
import { LearningModuleView } from "./learning-module";
import { realtorLlmsText } from "./llms";
import { realtorMetadata } from "./metadata";
import { REALTOR_PATHS } from "./paths";
import { CLASSIC_FALLBACK } from "./plan-prices";
import { appJsonLd, moduleJsonLd, moduleTitle, pageJsonLd } from "./seo";

type Graph = { "@graph": Record<string, unknown>[] };
const graph = (data: unknown) => (data as Graph)["@graph"];
const LIVE = { ...CLASSIC_FALLBACK, monthly: "₹3,250.50", yearly: "₹2,600" };
const lesson: LearningModule = {
  id: "696e2e7d649465c2821eda2e", name: "INDUSTRY OVERVIEW", description: "How broking works.", cover: "", languages: [],
  parts: [{ id: "p", title: "Module 1: Image", lessons: [{ id: "l", title: "Image of a broker", cover: "", transcript: "Brokers in India <build> trust.", video: "", videos: [] }] }],
};

describe("realtor pages for search and answer engines", () => {
  it("keeps every FAQ answer and lesson transcript in the HTML while closed", () => {
    const html = renderToStaticMarkup(<FaqList items={HOME_FAQS} />);
    expect(html).toContain("Verify your mobile by OTP");
    expect(html).not.toContain("<details open");
    expect(renderToStaticMarkup(<LearningModuleView module={lesson} />)).toContain("Brokers in India &lt;build&gt; trust.");
  });

  it("describes a page's questions and its place in the site", () => {
    const nodes = graph(pageJsonLd({ path: REALTOR_PATHS.aiR, title: "Ai-R", description: "d", faqs: AI_R_FAQS }));
    const of = (type: string) => nodes.find((n) => n["@type"] === type)!;
    expect(of("FAQPage").mainEntity).toHaveLength(AI_R_FAQS.length);
    expect((of("BreadcrumbList").itemListElement as { name: string }[]).map((i) => i.name)).toEqual(["Rezide", "For realtors", "Ai-R"]);
    expect(of("WebPage").url).toMatch(/^https:\/\/.+\/realtors\/ai-r$/);
  });

  it("states the live prices everywhere", () => {
    expect((appJsonLd(LIVE).offers as { price: number }[]).map((o) => o.price)).toEqual([0, 3250.5, 2600]);
    expect(pricingFaqs(LIVE)[0][1]).toContain("₹3,250.50 per user per month, or ₹2,600");
    const text = realtorLlmsText(LIVE, []);
    expect(text).toContain("₹3,250.50");
    expect(text).not.toContain("₹2,500");
  });

  it("names a plan only if it is sold", () => {
    const all = [HOME_FAQS, AI_R_FAQS, FEATURE_FAQS, DEMO_FAQS, SALES_FAQS, pricingFaqs(LIVE)].flat();
    expect(all.filter(([q, a]) => /\bAdvanced\b/.test(q + a))).toEqual([]);
  });

  it("describes a Learning Center module by its lessons", () => {
    expect(moduleTitle("INDUSTRY OVERVIEW")).toBe("Industry Overview");
    expect(moduleTitle("Using the CRM")).toBe("Using the CRM");
    expect(moduleJsonLd(lesson).hasPart).toEqual([{ "@type": "LearningResource", name: "Image of a broker", text: "Brokers in India <build> trust." }]);
  });

  it("lets results quote the page and preview a large image", () => {
    expect(realtorMetadata({ title: "t", description: "d", path: REALTOR_PATHS.home })).toMatchObject({ alternates: { canonical: "/realtors" }, robots: { index: true, "max-snippet": -1, "max-image-preview": "large" } });
  });
});
