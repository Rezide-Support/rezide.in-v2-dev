import { connection } from "next/server";
import { getLearningModules } from "@/features/realtor-site/learning.server";
import { realtorLlmsText } from "@/features/realtor-site/llms";
import { CLASSIC_FALLBACK } from "@/features/realtor-site/plan-prices";
import { getClassicPrices } from "@/features/realtor-site/public-plans";

export async function GET() {
  await connection();
  const [prices, modules] = await Promise.all([getClassicPrices(), getLearningModules().catch(() => [])]);
  return new Response(realtorLlmsText(prices ?? CLASSIC_FALLBACK, modules), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
