import { Bot, Brain, Building2, CalendarCheck, Globe, Handshake, Link2, Megaphone, MessageSquareText, PanelsTopLeft, Target, Zap, type LucideIcon } from "lucide-react";

/*
 * What the pricing page says about each plan. The cards and the compare table both read from here, so they can't
 * disagree. Classic's price is not here: it comes from billing (./plan-prices.ts).
 */
export type PlanId = "free" | "classic" | "custom";
export type PlanFeature = { icon: LucideIcon; text: string };
export type Plan = {
  name: string;
  audience: string;
  /** The price shown, or null when billing sets it. */
  price: string | null;
  button: string;
  /** The line under the button; Classic's depends on how it is billed. */
  note: string | null;
  features: readonly PlanFeature[];
};

/** Left to right, on the cards and in the table. */
export const PLAN_ORDER = ["free", "classic", "custom"] as const satisfies readonly PlanId[];

export const PLANS: Record<PlanId, Plan> = {
  free: {
    name: "Free",
    audience: "For one realtor getting started",
    price: "₹0",
    button: "Start free",
    note: "No payment needed. Upgrade anytime.",
    features: [
      { icon: PanelsTopLeft, text: "Basic CRM functionality" },
      { icon: Target, text: "Potential clients for your listings" },
      { icon: Building2, text: "Recommended properties for clients" },
      { icon: Bot, text: "Access to 1 AI agent" },
      { icon: Zap, text: "Free 10 lakh AI tokens" },
      { icon: Megaphone, text: "Limited access to Marketing Center" },
    ],
  },
  classic: {
    name: "Classic",
    audience: "For realtors and teams ready to grow",
    price: null,
    button: "Get Classic",
    note: null,
    features: [
      { icon: Brain, text: "AI-powered advanced CRM" },
      { icon: Globe, text: "Priority matchmaking across the network" },
      { icon: Bot, text: "Multiple AI agents for business automation" },
      { icon: CalendarCheck, text: "My Day: organize visits, meetings" },
      { icon: Megaphone, text: "Unlimited access to Marketing Center" },
      { icon: Link2, text: "Multiple lead source integrations" },
    ],
  },
  custom: {
    name: "Custom",
    audience: "For large firms",
    price: "Talk to us",
    button: "Contact sales",
    note: "Priced for your firm, billed yearly.",
    features: [
      { icon: Zap, text: "Firm pool of AI tokens" },
      { icon: MessageSquareText, text: "Service and marketing chatbots" },
      { icon: Link2, text: "All integrations, set up for you" },
      { icon: Handshake, text: "Dedicated account manager" },
    ],
  },
};

export const PLAN_POINTS = ["Start free, no payment needed", "Set up in under 5 minutes", "Upgrade anytime"] as const;
export const PRICES_NOTE = "Prices are for desktop and exclude GST. App plans start at ₹3,000 per user per month.";

/** true: included; false: not included. */
export type CompareValue = string | boolean;
export type CompareRow = { feature: string } & Record<PlanId, CompareValue>;
export type CompareSection = { title: string; rows: readonly CompareRow[] };

const row = (feature: string, free: CompareValue, classic: CompareValue, custom: CompareValue): CompareRow => ({ feature, free, classic, custom });

export const COMPARE_SECTIONS: readonly CompareSection[] = [
  {
    title: "Your plan",
    rows: [
      row("Users", "1", "Up to 10", "Agreed with you"),
      row("Contacts", "1,000", "5,000", "Unlimited"),
    ],
  },
  {
    title: "CRM",
    rows: [
      row("CRM features", "Basic", "AI-powered, advanced", "AI-powered, advanced"),
      row("Property listings", "Unlimited", "Unlimited", "Unlimited"),
      row("Leads in one place", true, true, true),
      row("Client visit scheduling", true, true, true),
      row("Tasks and reminders", true, true, true),
      row("My Day: visits and meetings", false, true, true),
      row("Firm and team management", false, true, true),
      row("Reports", "Business overview", "Business and team analytics", "Business and team analytics"),
      row("Lead source integrations", false, "Multiple, with routing", "All, set up for you"),
    ],
  },
  {
    title: "Property data",
    rows: [
      row("Data on 20,000 projects", true, true, true),
      row("Unit, floor and site plans", true, true, true),
      row("Market property listings", true, true, true),
      row("Government transaction records", "Limited", "Full", "Full"),
    ],
  },
  {
    title: "Matching and marketing",
    rows: [
      row("Matchmaking for leads and listings", "Included", "Priority, across the network", "Priority, across the network"),
      row("Videos, brochures and flyers", "50", "250 every month", "Firm pool"),
      row("Firm and realtor branding", false, true, true),
      row("Marketing Center", "Limited", "Unlimited", "Unlimited"),
      row("Service and marketing chatbots", false, false, true),
    ],
  },
  {
    title: "Ai-R, intelligence for realtors",
    rows: [
      row("AI tokens", "10 lakh, one time", "50 lakh per user, monthly", "Firm pool"),
      row("AI agents", "1", "Multiple", "Multiple"),
      row("Exclusive client and owner leads", false, true, true),
    ],
  },
  {
    title: "Support",
    rows: [
      row("Chat support", "In-app chat", "Dedicated WhatsApp chat", "WhatsApp group"),
      row("Dedicated account manager", false, false, true),
      row("Training sessions", false, false, "Unlimited"),
    ],
  },
];
