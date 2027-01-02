import { absoluteUrl } from "@/lib/seo";
import { AI_AGENTS } from "./ai-r-content";
import { APP_FEATURES } from "./all-features-content";
import { AI_R_FAQS, FEATURE_FAQS, HOME_FAQS, WHAT_IS_REZIDE, pricingFaqs, type Faq } from "./faqs";
import type { LearningModuleSummary } from "./learning";
import { APP_STORE_URL, PLAY_STORE_URL, REALTOR_PATHS, learningModulePath } from "./paths";
import type { ClassicPrices } from "./plan-prices";
import { moduleDescription, moduleTitle } from "./seo";

/** /realtors/llms.txt: the realtor pages as plain Markdown, for AI assistants (llmstxt.org). */
export function realtorLlmsText(prices: ClassicPrices, modules: LearningModuleSummary[]): string {
  const link = (name: string, path: string, about: string) => `- [${name}](${absoluteUrl(path)}): ${about}`;
  // A question asked on two pages is answered once, about plans as the pricing page does.
  const pricing = pricingFaqs(prices);
  const answered = new Set(["What are the paid plans on Rezide?", ...pricing.map(([q]) => q)]);
  const faqs = [...new Map([...pricing, ...HOME_FAQS.filter(([q]) => !answered.has(q)), ...AI_R_FAQS, ...FEATURE_FAQS].map((f: Faq) => [f[0], f])).values()];
  return [
    "# Rezide for realtors",
    `> ${WHAT_IS_REZIDE}`,
    "## Pages",
    [
      link("Why Rezide", REALTOR_PATHS.home, "overview for real-estate brokers"),
      link("Ai-R", REALTOR_PATHS.aiR, "the AI agents and what each one does"),
      link("All features", REALTOR_PATHS.features, "every feature of the app"),
      link("Pricing", REALTOR_PATHS.pricing, "Free, Classic and Custom plans"),
      link("Schedule a demo", REALTOR_PATHS.demo, "book a live demo"),
      link("Contact sales", REALTOR_PATHS.sales, "custom plans for large firms"),
      link("Terms & Conditions", REALTOR_PATHS.terms, "terms for realtors"),
      link("Privacy Policy", REALTOR_PATHS.privacy, "privacy policy for realtors"),
      `- [iPhone app](${APP_STORE_URL}), [Android app](${PLAY_STORE_URL})`,
    ].join("\n"),
    "## Ai-R agents",
    AI_AGENTS.map(([name, , line, detail]) => `- ${name}: ${line} ${detail}`).join("\n"),
    "## Features",
    APP_FEATURES.map((f) => `- ${f.title}`).join("\n"),
    "## Learning Center",
    [link("Learning Center", REALTOR_PATHS.learning, "lessons on real-estate broking and Rezide"), ...modules.map((m) => link(moduleTitle(m.name), learningModulePath(m.id), moduleDescription(m)))].join("\n"),
    "## Questions and answers",
    ...faqs.map(([q, a]) => `### ${q}\n\n${a}`),
  ].join("\n\n") + "\n";
}
