/** A plan from `GET /v1/subscription/public/plans` (the fields the pricing page reads); rupees, without GST. */
export type PublicPlan = {
  code: string;
  seat_inr: number;
  amount_inr?: number;
  /** `seat_inr` is a user's price for the whole year. */
  yearly?: { seat_inr?: number; seat_inr_per_month: number; percent_off: number | null } | null;
};

export type ClassicPrices = {
  monthly: string;
  /** A month's price when billed yearly; null when the plan isn't sold by the year. */
  yearly: string | null;
  /** A user's whole year when billed yearly. */
  yearlyTotal: string | null;
  /** What a user saves in a year by paying yearly; null when nothing. */
  yearlySaving: string | null;
  yearlyLabel: string;
  description: string;
};

/** Shown while the live prices load, or when they can't. */
export const CLASSIC_FALLBACK: ClassicPrices = { monthly: "₹2,500", yearly: "₹2,000", yearlyTotal: "₹24,000", yearlySaving: "₹6,000", yearlyLabel: "Yearly, save 20%", description: "" };

const rupees = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

export function classicPrices(plan: PublicPlan): ClassicPrices {
  const flat = (plan.amount_inr ?? 0) > 0 ? ` + ${rupees(plan.amount_inr!)} flat` : "";
  const y = plan.yearly ?? null;
  const total = y ? (y.seat_inr ?? y.seat_inr_per_month * 12) : 0;
  const saving = y ? Math.round((plan.seat_inr * 12 - total) * 100) / 100 : 0;
  return {
    monthly: rupees(plan.seat_inr),
    yearly: y ? rupees(y.seat_inr_per_month) : null,
    yearlyTotal: y ? rupees(total) : null,
    yearlySaving: saving > 0 ? rupees(saving) : null,
    yearlyLabel: y?.percent_off ? `Yearly, save ${Number(y.percent_off.toFixed(1))}%` : "Yearly",
    description: y ? "" : `${rupees(plan.seat_inr)}/month per user${flat}`,
  };
}
