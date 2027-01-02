import { absoluteUrl, clip } from "@/lib/seo";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { AI_AGENTS } from "./ai-r-content";
import { APP_FEATURES } from "./all-features-content";
import type { Faq } from "./faqs";
import type { LearningModule, LearningModuleSummary } from "./learning";
import { APP_STORE_URL, PLAY_STORE_URL, REALTOR_PATHS, learningModulePath } from "./paths";
import type { ClassicPrices } from "./plan-prices";

/*
 * schema.org structured data (JSON-LD) of the realtor pages. It only describes what the page shows: no ratings, reviews
 * or videos, as the pages have none of their own (the Ai-R clips are one sample video).
 */

type Node = Record<string, unknown>;
const ORGANIZATION = { "@id": `${SITE_URL}/#organization` };
const WEBSITE = { "@id": `${SITE_URL}/#website` };
const APP = { "@id": `${absoluteUrl(REALTOR_PATHS.home)}#app` };

const organization: Node = {
  "@type": "Organization",
  ...ORGANIZATION,
  name: SITE_NAME,
  url: SITE_URL,
  logo: absoluteUrl("/brand/rezide-wordmark.svg"),
  areaServed: { "@type": "Country", name: "India" },
  sameAs: ["https://www.youtube.com/@Rezide_in", APP_STORE_URL, PLAY_STORE_URL],
  contactPoint: { "@type": "ContactPoint", contactType: "sales", url: absoluteUrl(REALTOR_PATHS.sales), areaServed: "IN" },
};
const website: Node = { "@type": "WebSite", ...WEBSITE, name: SITE_NAME, url: SITE_URL, inLanguage: "en-IN", publisher: ORGANIZATION };

type PageData = {
  /** A schema.org WebPage type. */
  type?: "WebPage" | "ContactPage" | "CollectionPage" | "AboutPage";
  path: string;
  title: string;
  description: string;
  /** Pages between the realtor home and this one. */
  parents?: { name: string; path: string }[];
  faqs?: readonly Faq[];
  /** What the page is about, by its @id. */
  about?: Node;
  extra?: Node[];
};

/** A page's whole structured data: who publishes it, the page, its breadcrumb trail, its questions and anything `extra`. */
export function pageJsonLd({ type = "WebPage", path, title, description, parents = [], faqs = [], about = APP, extra = [] }: PageData): Node {
  const url = absoluteUrl(path);
  const isHome = path === REALTOR_PATHS.home;
  const trail = [{ name: SITE_NAME, path: "/" }, { name: "For realtors", path: REALTOR_PATHS.home }, ...(isHome ? [] : [...parents, { name: title, path }])];
  return {
    "@context": "https://schema.org",
    "@graph": [
      organization,
      website,
      { "@type": type, "@id": `${url}#page`, url, name: title, description, inLanguage: "en-IN", isPartOf: WEBSITE, publisher: ORGANIZATION, about, breadcrumb: { "@id": `${url}#breadcrumb` } },
      { "@type": "BreadcrumbList", "@id": `${url}#breadcrumb`, itemListElement: trail.map((t, i) => ({ "@type": "ListItem", position: i + 1, name: t.name, item: absoluteUrl(t.path) })) },
      ...(faqs.length ? [{ "@type": "FAQPage", "@id": `${url}#faq`, isPartOf: { "@id": `${url}#page` }, mainEntity: faqs.map(([name, text]) => ({ "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text } })) }] : []),
      ...extra,
    ],
  };
}

const rupees = (shown: string) => Number(shown.replace(/[^\d.]/g, ""));

/** The app and its plans; prices as the pricing page shows them. */
export function appJsonLd(prices: ClassicPrices): Node {
  const url = absoluteUrl(REALTOR_PATHS.pricing);
  const classic = (name: string, shown: string) => ({
    "@type": "Offer", name, url, price: rupees(shown), priceCurrency: "INR",
    priceSpecification: { "@type": "UnitPriceSpecification", price: rupees(shown), priceCurrency: "INR", unitText: "user per month", valueAddedTaxIncluded: false },
  });
  return {
    "@type": "SoftwareApplication",
    ...APP,
    name: "Rezide for Brokers",
    url: absoluteUrl(REALTOR_PATHS.home),
    description: "CRM, property database, co-broking matches and AI agents for real-estate brokers in India.",
    applicationCategory: "BusinessApplication",
    operatingSystem: "iOS, Android, Web",
    downloadUrl: [APP_STORE_URL, PLAY_STORE_URL],
    screenshot: absoluteUrl("/images/realtor-corner/mobile.png"),
    audience: { "@type": "BusinessAudience", audienceType: "Real-estate brokers" },
    featureList: APP_FEATURES.map((f) => f.title),
    publisher: ORGANIZATION,
    offers: [
      { "@type": "Offer", name: "Free", url, price: 0, priceCurrency: "INR" },
      classic("Classic, billed monthly", prices.monthly),
      ...(prices.yearly ? [classic("Classic, billed yearly", prices.yearly)] : []),
    ],
  };
}

const itemList = (path: string, name: string, items: Node[]): Node => ({
  "@type": "ItemList", "@id": `${absoluteUrl(path)}#list`, name, numberOfItems: items.length,
  itemListElement: items.map((item, i) => ({ "@type": "ListItem", position: i + 1, ...item })),
});

export const agentsJsonLd = () => itemList(REALTOR_PATHS.aiR, "Ai-R agents", AI_AGENTS.map(([name, , line]) => ({ name, description: line })));
export const featuresJsonLd = () => itemList(REALTOR_PATHS.features, "Rezide features for realtors", APP_FEATURES.map((f) => ({ name: f.title, description: f.points[0] })));
export const modulesJsonLd = (modules: LearningModuleSummary[]) =>
  itemList(REALTOR_PATHS.learning, "Learning Center modules", modules.map((m) => ({ name: moduleTitle(m.name), url: absoluteUrl(learningModulePath(m.id)) })));

/** "INDUSTRY OVERVIEW" → "Industry Overview"; other names as written. */
export const moduleTitle = (name: string) => (name === name.toUpperCase() ? name.toLowerCase().replace(/(^|\s)\p{L}/gu, (c) => c.toUpperCase()) : name).trim();
export const moduleDescription = (m: Pick<LearningModule, "name" | "description">) => clip(m.description) || `${moduleTitle(m.name)}: lessons for real-estate brokers in Rezide's Learning Center.`;

export function moduleJsonLd(m: LearningModule): Node {
  const url = absoluteUrl(learningModulePath(m.id));
  return {
    "@type": "LearningResource",
    "@id": `${url}#lessons`,
    name: moduleTitle(m.name),
    description: moduleDescription(m),
    url,
    inLanguage: "en",
    isAccessibleForFree: true,
    audience: { "@type": "Audience", audienceType: "Real-estate brokers" },
    provider: ORGANIZATION,
    ...(m.cover ? { image: m.cover } : {}),
    hasPart: m.parts.flatMap((p) => p.lessons).map((l) => ({ "@type": "LearningResource", name: l.title.trim(), ...(l.transcript.trim() ? { text: l.transcript.trim() } : {}) })),
  };
}
