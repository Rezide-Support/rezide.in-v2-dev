import { CLASSIC_FALLBACK, type ClassicPrices } from "./plan-prices";
import { AI_AGENTS } from "./ai-r-content";

/*
 * Questions and answers of the realtor pages. Each list is shown on its page, described in that page's structured data
 * (./seo.ts) and repeated in /realtors/llms.txt, so all three always say the same. Answers open with the answer itself,
 * and state only what the pages, billing or the app stores show.
 */
export type Faq = readonly [question: string, answer: string];

export const WHAT_IS_REZIDE =
  "Rezide is an app and desktop platform for real-estate brokers in India. It brings together a CRM, a property database of projects, towers and units, co-broking matches with other realtors, and Ai-R, a team of ready-to-use AI agents.";

const paidPlans = (p: ClassicPrices) =>
  `Rezide has two paid plans, Classic and Custom. On desktop, Classic costs ${p.monthly} per user per month${p.yearly && p.yearly !== p.monthly ? `, or ${p.yearly} per user per month when billed yearly` : ""}. App plans start at ₹3,000 per user per month. Custom is priced for each firm. GST is extra.`;

const freeVsClassic = (freeAi: string, classicAi: string): Faq => [
  "What is the difference between the Free and Classic plans?",
  `Free is for one user, with up to 1,000 contacts, ${freeAi} and 50 videos, brochures or flyers. Classic adds firm and team management, up to 5,000 contacts, ${classicAi} per user every month, 250 videos, brochures or flyers monthly, portal lead integration, priority matchmaking and firm branding.`,
];
const NAR: Faq = ["Do NAR-India members get a special rate?", "Yes. Rezide is a partner to NAR-India, and its members get special rates on paid plans. The member rate is applied automatically."];

export const HOME_FAQS: readonly Faq[] = [
  ["What is Rezide for realtors?", WHAT_IS_REZIDE],
  ["Does Rezide offer a free plan?", "Yes. Rezide has a free plan for one user at ₹0, with core CRM tools and limited AI and communication features."],
  ["What can I get in the free plan?", "The free plan includes lead, property, inventory, visit, offer and task management, 1,000 contacts, 1M one-time AI credits and 100 WhatsApp utility messages."],
  ["What are the paid plans on Rezide?", paidPlans(CLASSIC_FALLBACK)],
  freeVsClassic("1 million one-time AI credits", "5 million AI credits"),
  ["How do I register on Rezide?", "Verify your mobile by OTP, complete your profile, enter your firm GSTIN and RERA ID, then choose a plan. Free sign-up is available on app and desktop."],
];

export const pricingFaqs = (prices: ClassicPrices): readonly Faq[] => [
  ["How much does Rezide cost?", `Rezide is free for one user. ${paidPlans(prices)}`],
  freeVsClassic("10 lakh one-time AI tokens", "50 lakh AI tokens"),
  ["What is included in the Custom plan?", "Custom is for large firms. It includes a firm-wide pool of AI tokens and downloads, unlimited contacts, integrations set up with support, a dedicated account manager, WhatsApp group support and unlimited training sessions."],
  NAR,
  ["Do I need to pay to start?", "No. The Free plan needs no payment, and you can upgrade at any time."],
];

export const AI_R_FAQS: readonly Faq[] = [
  ["What is Ai-R?", `Ai-R is Rezide's artificial intelligence for realtors: ${AI_AGENTS.length} ready-to-use AI agents that list properties, qualify and route leads, match buyers with listings, suggest prices, make proposals and manage site visits.`],
  ["Which AI agents does Ai-R have?", `Ai-R has ${AI_AGENTS.length} agents: ${AI_AGENTS.slice(0, -1).map(([name]) => name).join(", ")} and ${AI_AGENTS.at(-1)![0]}.`],
  ["Does Ai-R need any setup or training?", "No. Ai-R needs no setup, training or connectors. It runs in the background of the Rezide app."],
  ["Can I use Ai-R on the free plan?", "Yes. The Free plan includes 1 million one-time AI credits and one AI agent, List Smart. Classic includes 5 million AI credits per user every month and access to all upcoming agents."],
];

export const FEATURE_FAQS: readonly Faq[] = [
  ["What can brokers do with Rezide?", "Brokers can list properties, manage contacts and leads, match buyers with listings, create photos, videos and flyers, schedule site visits, negotiate offers and prepare documents such as LOIs and MOUs, all in one app."],
  ["What is a tower stack?", "A tower stack is a floor-by-floor view of every unit in a residential tower. In Rezide it shows each unit's BHK, area, Vaastu and view, and fills in those details when you list a property."],
  ["Can I hide unit details when I share a listing?", "Yes. You can mask unit-level information on a listing to protect your inventory."],
  ["Does Rezide work with WhatsApp?", "Yes. Rezide has a WhatsApp Business API (WABA) chatbot that sends personalised, automated replies to your clients."],
];

export const DEMO_FAQS: readonly Faq[] = [
  ["How do I book a Rezide demo?", "Verify your mobile number with an OTP, enter your firm's details, then pick a time in the calendar. The meeting details come to your email."],
  ["What will I see in the demo?", "The CRM, the Ai-R agents, property listing from the tower stack, marketing content tools and co-broking matches."],
  ["Can I try Rezide without a demo?", "Yes. You can register for the Free plan on the app or desktop without any payment."],
];

export const SALES_FAQS: readonly Faq[] = [
  ["Who is the Custom plan for?", "Large real-estate firms that need a shared pool of AI credits and downloads, integrations and a dedicated account manager."],
  ["How much does the Custom plan cost?", "It is priced for each firm and billed yearly. Share your firm's details and our sales team will call you."],
];
