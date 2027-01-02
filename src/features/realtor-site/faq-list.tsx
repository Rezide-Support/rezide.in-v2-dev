import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Faq } from "./faqs";

/**
 * Questions that open one at a time. Native <details>, not the site's Accordion: that leaves closed answers out of the
 * HTML, where search and answer engines look for them.
 */
export function FaqList({ items }: { items: readonly Faq[] }) {
  return (
    <div>
      {items.map(([question, answer]) => (
        <details key={question} name="realtor-faq" className="group border-b">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-8 rounded-lg py-4 text-[13px] font-semibold text-[#111318] outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm [&::-webkit-details-marker]:hidden">
            <h3>{question}</h3>
            <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
          </summary>
          <p className="max-w-[720px] pb-4 text-sm leading-6 text-[#5d606e]">{answer}</p>
        </details>
      ))}
    </div>
  );
}

/**
 * The pricing page's: the heading beside the questions on wide screens, and the first one open. No
 * shared `name`: the copy shown while prices load would then keep this one's first question closed.
 */
export function SplitFaqSection({ items, title }: { items: readonly Faq[]; title: string }) {
  return (
    <section aria-labelledby="faq-title" className="mx-auto flex w-full max-w-[1344px] flex-col gap-4 px-4 pb-14 text-[#111318] md:px-8 lg:flex-row lg:gap-12 lg:pb-[88px]">
      <h2 id="faq-title" className="text-[30px] leading-[1.1] font-semibold tracking-[-1px] lg:w-[280px] lg:shrink-0 lg:text-[40px]">{title}</h2>
      <div className="min-w-0 flex-1">
        {items.map(([question, answer], i) => (
          <details key={question} open={i === 0} className="group border-b border-[#E1E3E8]">
            <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-4 py-3.5 text-base leading-6 font-semibold [&::-webkit-details-marker]:hidden">
              <h3>{question}</h3>
              <ChevronDown className="size-[22px] shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" strokeWidth={1.7} aria-hidden />
            </summary>
            <p className="pr-9 pb-5 text-[15px] leading-[1.6] text-[#545A66]">{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

/** The list with its heading, as a page's last section. */
export function FaqSection({ items, title = "Frequently Asked Questions", className }: { items: readonly Faq[]; title?: string; className?: string }) {
  return (
    <section className={cn("mx-auto w-full max-w-[1240px] px-6 pb-14 sm:px-14", className)}>
      <h2 className="mb-3 text-2xl font-semibold tracking-[-0.5px] text-[#090a0d] sm:text-[30px]">{title}</h2>
      <FaqList items={items} />
    </section>
  );
}
