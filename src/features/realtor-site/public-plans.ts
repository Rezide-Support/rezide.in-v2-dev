import "server-only";
import { upstream } from "@/lib/api/rezide-upstream";
import { classicPrices, type ClassicPrices, type PublicPlan } from "./plan-prices";

/** Classic's prices as billing sells them, or null when the subscription service can't be read (the page's own figures stand). */
export async function getClassicPrices(): Promise<ClassicPrices | null> {
  try {
    const body = (await upstream("/subscription/public/plans", undefined, 300, false)) as { plans?: PublicPlan[] };
    const plan = body.plans?.find((p) => p.code === "classic");
    return plan ? classicPrices(plan) : null;
  } catch {
    return null;
  }
}
