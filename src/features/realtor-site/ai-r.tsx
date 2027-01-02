import Image from "next/image";
import { cn } from "@/lib/utils";
import { AI_AGENTS } from "./ai-r-content";
import { AiRVideo } from "./ai-r-video";

export function AiR() {
  return (
    <>
      <section className="relative isolate overflow-hidden bg-[#252021] text-white">
        <Image src="/images/realtor-corner/ai-r.png" alt="" fill priority sizes="100vw" className="-z-10 object-cover object-center" />
        <div className="absolute inset-0 -z-10 bg-black/65" />
        <div className="mx-auto flex min-h-[620px] max-w-[1240px] flex-col items-center justify-center gap-8 px-6 py-8 text-center sm:gap-10 sm:px-14 sm:py-16 lg:flex-row lg:justify-between lg:gap-16 lg:py-20 lg:text-left">
          <div className="max-w-[450px]">
            <h1>
              <span className="block text-5xl font-semibold tracking-[-1.5px] sm:text-6xl">Ai-R</span>{" "}
              <span className="mt-2 block text-sm font-medium tracking-[-0.1px] uppercase sm:text-base">Artificial intelligence for realtors</span>
            </h1>
            <p className="mx-auto mt-5 max-w-[390px] text-xs leading-4 text-white/85 sm:text-sm sm:leading-5 lg:mx-0">No setup. No training. No connectors. Zero learning. It runs in the background, helping you build relationships and close deals.</p>
          </div>
          <div className="relative aspect-[1.55/1] w-full max-w-[560px] overflow-hidden rounded-[12px] bg-black shadow-2xl">
            <AiRVideo label="Ai-R video" />
          </div>
        </div>
      </section>
      <section aria-label="Ai-R agents" className="mx-auto w-full max-w-[1240px] px-6 pt-8 pb-10 sm:px-14 sm:pt-12 sm:pb-16">
        {AI_AGENTS.map(([title, pill, subheading, content], index) => (
          <article key={title} className="grid min-w-0 grid-cols-1 items-center gap-4 py-2 lg:grid-cols-2 lg:gap-8">
            <div className={cn("relative aspect-video w-full overflow-hidden rounded-[16px] bg-[#eef0f8] shadow-sm", index % 2 === 1 && "lg:order-2")}>
              <AiRVideo label={`${title} video`} muted loop />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="min-w-0 flex-1 text-lg font-semibold text-[#111318] sm:text-[24px]">{String(index + 1).padStart(2, "0")} {title}</h2>
                <span className="shrink-0 rounded-full bg-[#b2926c] px-3 py-2 text-xs font-semibold text-white uppercase sm:px-4 sm:py-2.5 sm:text-sm">{pill}</span>
              </div>
              <p className="mt-1 text-base leading-6 font-semibold text-[#111318] sm:text-lg sm:leading-7">{subheading}</p>
              <p className="mt-2 max-w-[500px] text-sm leading-5 text-[#8a8f9d] sm:text-base sm:leading-6">{content}</p>
            </div>
          </article>
        ))}
      </section>
    </>
  );
}
