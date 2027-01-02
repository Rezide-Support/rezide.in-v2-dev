"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { BrokerLink } from "./broker-link";
import { REALTOR_PATHS } from "./paths";
import type { ClassicPrices } from "./plan-prices";
import { PLANS, type PlanId } from "./pricing-content";

/** How Classic is billed: one choice for every price and Classic link on the page. */
export type Billing = { prices: ClassicPrices; yearly: boolean; setYearly: (yearly: boolean) => void };

/** Two texts in one place, sized for the larger, so nothing moves when the other one shows. */
export function Either({ second, a, b, className }: { second: boolean; a: ReactNode; b: ReactNode; className?: string }) {
  return (
    <span className={cn("grid", className)}>
      <span className={cn("col-start-1 row-start-1", second && "invisible")}>{a}</span>
      {b !== null && <span className={cn("col-start-1 row-start-1", !second && "invisible")}>{b}</span>}
    </span>
  );
}

export function BillingSwitch({ billing: { prices, yearly, setYearly }, className }: { billing: Billing; className?: string }) {
  if (prices.yearly === null) return null;
  return (
    <div role="group" aria-label="Billing" className={cn("flex rounded-full p-1", className)}>
      {[false, true].map((y) => (
        <button
          key={String(y)}
          type="button"
          data-billing={y ? "yearly" : "monthly"}
          aria-pressed={yearly === y}
          onClick={() => setYearly(y)}
          className={cn("min-h-11 flex-1 cursor-pointer rounded-full px-3 text-sm font-semibold whitespace-nowrap transition-colors sm:px-[18px]", yearly === y ? "bg-[#111318] text-white" : "text-[#111318] hover:bg-black/5")}
        >
          {y ? prices.yearlyLabel : "Monthly"}
        </button>
      ))}
    </div>
  );
}

/** A plan's button: sign-up on Broker Corner with the plan chosen, or the sales form. */
export function PlanLink({ plan, yearly, className, children }: { plan: PlanId; yearly: boolean; className?: string; children?: ReactNode }) {
  const props = { className: cn("flex items-center justify-center rounded-full text-center font-semibold whitespace-nowrap transition-colors", className) };
  const label = children ?? PLANS[plan].button;
  if (plan === "custom") return <Link href={REALTOR_PATHS.sales} {...props}>{label}</Link>;
  return <BrokerLink params={{ plan, cycle: plan === "classic" && yearly ? "yearly" : undefined }} {...props}>{label}</BrokerLink>;
}
