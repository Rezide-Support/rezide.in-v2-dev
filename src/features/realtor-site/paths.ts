/** The public realtor pages, moved here from brokers.rezide.in. */
export const REALTOR_PATHS = {
  home: "/realtors",
  why: "/realtors/why-rezide",
  aiR: "/realtors/ai-r",
  features: "/realtors/all-features",
  pricing: "/realtors/pricing",
  learning: "/realtors/learning-center",
  demo: "/realtors/schedule-demo",
  sales: "/realtors/contact-sales",
  terms: "/realtors/legal/terms",
  privacy: "/realtors/legal/privacy",
} as const;

export const APP_STORE_URL = "https://apps.apple.com/in/app/rezide-for-brokers/id6476378748";
export const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.rezide";

export const learningModulePath = (id: string) => `${REALTOR_PATHS.learning}/${encodeURIComponent(id)}`;

export const REALTOR_NAV = [
  { label: "Why Rezide?", href: REALTOR_PATHS.home, match: [REALTOR_PATHS.home, REALTOR_PATHS.why] },
  { label: "Ai-R", href: REALTOR_PATHS.aiR, match: [REALTOR_PATHS.aiR], keepCase: true },
  { label: "Pricing", href: REALTOR_PATHS.pricing, match: [REALTOR_PATHS.pricing] },
  // { label: "Learning Center", href: REALTOR_PATHS.learning, match: [REALTOR_PATHS.learning] },
] as const satisfies readonly { label: string; href: string; match: readonly string[]; keepCase?: boolean }[];

/** Exact match, or a page under it; the home page only matches itself, as every page is under /realtors. */
export const isRealtorNavActive = (match: readonly string[], pathname: string) =>
  match.some((path) => pathname === path || (path !== REALTOR_PATHS.home && pathname.startsWith(`${path}/`)));
