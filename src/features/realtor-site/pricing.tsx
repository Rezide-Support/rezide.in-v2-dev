"use client";

import { ArrowRight, Check, Star } from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { NarLogo } from "./nar-logo";
import type { ClassicPrices } from "./plan-prices";
import { PricingCompare } from "./pricing-compare";
import { PLANS, PLAN_POINTS, PRICES_NOTE } from "./pricing-content";
import { BillingSwitch, Either, PlanLink, type Billing } from "./pricing-parts";

const NAR_MEMBERSHIP_URL = "https://register.narindia.org/register";

function PlainCard({ plan }: { plan: "free" | "custom" }) {
  const { name, audience, price, note, features } = PLANS[plan];
  return (
    <article aria-label={`${name} plan`} className="flex min-w-0 flex-col rounded-[24px] border border-[#E1E3E8] bg-white px-[22px] pt-6 pb-7 lg:px-7 lg:pt-[30px] lg:pb-[34px]">
      <h2 className="text-[22px] leading-7 font-semibold">{name}</h2>
      <p className="mt-1.5 text-[15px] leading-[22px] text-[#545A66]">{audience}</p>
      <p className={cn("mt-11 font-semibold tracking-[-1.5px] whitespace-nowrap", plan === "custom" ? "text-[40px]/[56px]" : "text-[48px]/[56px]")}>{price}</p>
      <PlanLink plan={plan} yearly={false} className="mt-[22px] min-h-[52px] border-[1.5px] border-[#111318] px-6 text-base hover:bg-black/5" />
      <p className="mt-3 text-[13px] leading-5 text-[#545A66]">{note}</p>
      <ul className="mt-[22px] space-y-4 border-t border-[#E1E3E8] pt-[26px]">
        {features.map(({ icon: Icon, text }) => (
          <li key={text} className="flex items-start gap-3.5 text-[15px] leading-6 font-medium lg:text-base lg:leading-6">
            <Icon className="size-6 shrink-0 text-[#A27B4E]" strokeWidth={1.7} aria-hidden />
            {text}
          </li>
        ))}
      </ul>
    </article>
  );
}

function ClassicCard({ billing: { prices, yearly, setYearly } }: { billing: Billing }) {
  const { name, audience, button, features } = PLANS.classic;
  const saves = prices.yearlySaving !== null;
  return (
    <article data-plan="classic" aria-label={`${name} plan, most popular`} className="flex min-w-0 flex-col rounded-[28px] bg-[#D3AC7E] p-[3px] text-white shadow-[0_24px_48px_-12px_rgba(17,19,24,0.38)] lg:-my-7">
      <p className="flex min-h-11 items-center justify-center gap-2 text-[15px] font-bold text-[#111318]">
        <Star className="size-[18px]" strokeWidth={1.7} aria-hidden />
        Most popular
      </p>
      <div className="flex flex-1 flex-col rounded-[25px] bg-[#111318] bg-[radial-gradient(120%_60%_at_100%_0%,rgba(211,172,126,0.26),rgba(211,172,126,0)_70%)] px-5 pt-[22px] pb-[26px] lg:px-[30px] lg:pt-[26px] lg:pb-[30px]">
        <h2 className="text-[26px] leading-[34px] font-bold tracking-[-0.4px] lg:text-[28px]">{name}</h2>
        <p className="mt-1 text-[15px] leading-[22px] text-[#D9DDE6]">{audience}</p>
        <p className="mt-[18px] h-6 text-[17px] leading-6 text-[#D9DDE6]">{yearly && saves && <s><span className="sr-only">Was </span>{prices.monthly}</s>}</p>
        <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
          <Either second={yearly} a={prices.monthly} b={prices.yearly} className="text-[50px] leading-[1.1] font-bold tracking-[-2px] whitespace-nowrap xl:text-[60px]" />
          <span className="text-[15px] text-[#D9DDE6]">per user/month</span>
        </p>
        <PlanLink plan="classic" yearly={yearly} className="mt-[18px] min-h-[58px] gap-2.5 bg-[#D3AC7E] px-6 text-[17px] font-bold text-[#111318] hover:bg-[#DDBB93]">
          {button}
          <ArrowRight className="size-5" strokeWidth={2} aria-hidden />
        </PlanLink>
        <Either
          second={yearly}
          a={`${prices.description ? `${prices.description}. ` : ""}Billed every month. GST extra.`}
          b={prices.yearlyTotal && `${prices.yearlyTotal} per user, billed once a year. GST extra.`}
          className="mt-3 text-center text-[13px] leading-5 text-[#D9DDE6]"
        />
        {saves && (
          <Either
            second={yearly}
            a={<button type="button" onClick={() => setYearly(true)} className="min-h-12 w-full cursor-pointer rounded-[14px] px-2 underline underline-offset-4">Pay yearly, save {prices.yearlySaving} per user a year</button>}
            b={<span className="flex min-h-12 items-center justify-center px-2 text-[#D3AC7E]">You save {prices.yearlySaving} per user every year</span>}
            className="mt-3 rounded-[14px] bg-white/8 text-center text-sm leading-5 font-semibold"
          />
        )}
        <ul className="mt-[18px] space-y-3 border-t border-white/16 pt-5">
          {features.map(({ icon: Icon, text }) => (
            <li key={text} className="flex min-h-[34px] items-center gap-3.5 text-[15px] leading-[22px] font-medium lg:text-base lg:leading-[22px]">
              <span aria-hidden className="grid size-[34px] shrink-0 place-items-center rounded-[10px] bg-[#D3AC7E]/14"><Icon className="size-5 text-[#D3AC7E]" strokeWidth={1.7} /></span>
              {text}
            </li>
          ))}
        </ul>
      </div>
    </article>
  );
}

function NarBanner() {
  return (
    <section aria-label="NAR-India members" className="flex flex-col gap-[18px] rounded-[20px] border border-[#A27B4E] bg-white p-5 lg:flex-row lg:items-center lg:gap-8 lg:px-7 lg:py-6">
      <NarLogo className="h-[50px] w-auto shrink-0 self-start lg:self-auto" />
      <div className="min-w-0 flex-1">
        <h2 className="text-[17px] leading-6 font-semibold">NAR-India members get a special rate on paid plans</h2>
        <p className="mt-1 text-[15px] leading-[22px] text-[#545A66]">It’s applied automatically. Not a member yet? Join to get member benefits.</p>
      </div>
      <a href={NAR_MEMBERSHIP_URL} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center justify-center rounded-full border-[1.5px] border-[#111318] px-6 text-[15px] font-semibold whitespace-nowrap transition-colors hover:bg-black/5">Become a member</a>
    </section>
  );
}

export function Pricing({ prices }: { prices: ClassicPrices }) {
  const [chosen, setChosen] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const yearly = chosen && prices.yearly !== null;
  const billing: Billing = { prices, yearly, setYearly: setChosen };
  const fromCard: Billing = {
    ...billing,
    setYearly: (next) => {
      setChosen(next);
      // The card's button goes once pressed: a keyboard carries on from the switch.
      top.current?.querySelector<HTMLElement>("[data-billing=yearly]")?.focus({ preventScroll: true });
    },
  };
  return (
    <div className="text-[#111318]">
      <section aria-label="Plans" className="bg-[#F4F3F1]">
        <div className="mx-auto flex w-full max-w-[1344px] flex-col gap-7 px-4 pt-9 pb-10 md:px-8 lg:gap-9 lg:pt-[60px] lg:pb-14">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between lg:gap-10">
            <div>
              <h1 className="text-4xl leading-[1.08] font-semibold tracking-[-1.5px] lg:text-[clamp(42px,4.2vw,56px)]">Choose your plan</h1>
              <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 lg:mt-[18px]">
                {PLAN_POINTS.map((point) => (
                  <li key={point} className="flex items-center gap-2 text-[15px] leading-[22px] font-medium">
                    <Check className="size-5 shrink-0 text-[#A27B4E]" strokeWidth={2} aria-hidden />
                    {point}
                  </li>
                ))}
              </ul>
            </div>
            <div ref={top} className="shrink-0">
              <BillingSwitch billing={billing} className="bg-white sm:w-fit" />
            </div>
          </div>
          <p aria-live="polite" className="sr-only">{yearly ? `Classic is ${prices.yearly} per user per month, billed yearly.` : `Classic is ${prices.monthly} per user per month, billed monthly.`}</p>
          <div className="mx-auto grid w-full max-w-[560px] grid-cols-1 gap-4 lg:max-w-none lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)_minmax(0,1fr)] lg:gap-5 lg:py-7">
            <PlainCard plan="free" />
            <ClassicCard billing={fromCard} />
            <PlainCard plan="custom" />
          </div>
          <div className="flex flex-col items-start gap-2 lg:flex-row lg:items-center lg:justify-between lg:gap-8">
            <p className="text-sm leading-[1.5] text-[#545A66]">{PRICES_NOTE}</p>
            <a href="#compare" className="inline-flex min-h-11 items-center rounded-sm text-[15px] font-semibold whitespace-nowrap underline underline-offset-4">Compare all features</a>
          </div>
          <NarBanner />
        </div>
      </section>
      <PricingCompare billing={billing} />
    </div>
  );
}
