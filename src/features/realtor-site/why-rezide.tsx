import Image from "next/image";
import Link from "next/link";
import { Bot, BriefcaseBusiness, Database, Handshake, MessageCircle, Users } from "lucide-react";
import { BrokerLink } from "./broker-link";
import { CallbackForm } from "./callback-form";
import { FaqList } from "./faq-list";
import { HOME_FAQS, WHAT_IS_REZIDE } from "./faqs";
import { NarLogo } from "./nar-logo";
import { APP_STORE_URL, PLAY_STORE_URL, REALTOR_PATHS } from "./paths";

const FEATURES = [
  [Bot, "Ai-R, your AI team", "Ready-to-use agents that list, match, price and follow up for you"],
  [Database, "Verified property database", "Projects, towers and units that update themselves."],
  [Users, "Co-broking platform", "Leads matched to listings. Listings matched to potential clients. Across the market."],
  [BriefcaseBusiness, "CRM built for realtors", "Every client, lead, visit and follow-up in one place."],
  [Handshake, "Built-in collaboration", "Work with your team and partners without losing context."],
  [MessageCircle, "Conversations that convert", "Stay on top of every conversation and close with confidence."],
] as const;

const HERO_BUTTON = "flex h-12 min-w-0 flex-1 items-center justify-center rounded-full border border-white px-3 text-xs font-semibold whitespace-nowrap transition-colors max-[380px]:h-10 max-[380px]:px-2 max-[380px]:text-[10px] lg:px-6 lg:text-sm";

function Hero() {
  return (
    <section className="relative min-h-[560px] overflow-hidden sm:h-[570px] sm:min-h-0">
      <Image src="/images/realtor-corner/hero.png" alt="" fill priority sizes="100vw" className="object-cover object-center" />
      <Image src="/images/realtor-corner/overlay-hero.png" alt="" fill sizes="100vw" className="object-cover object-center" />
      <div className="relative mx-auto flex h-full max-w-[850px] flex-col items-center justify-center gap-8 px-6 py-14 text-center max-[380px]:gap-4 max-[380px]:px-4 max-[380px]:py-8 md:flex-row md:py-0 md:text-left lg:gap-[60px]">
        <Image src="/images/realtor-corner/mobile.png" alt="Rezide property listings on a phone" width={1170} height={2532} sizes="260px" priority className="order-2 h-[270px] w-auto rounded-[24px] object-cover shadow-2xl max-[480px]:h-[290px] max-[380px]:h-[240px] md:order-1 md:h-[400px] lg:h-[480px] lg:-translate-x-6" />
        <div className="order-1 max-w-[450px] text-white max-[380px]:w-full md:order-2 md:max-w-[360px]">
          <h1 className="text-3xl leading-[1.04] font-semibold tracking-[-0.7px] max-[380px]:text-[27px] md:text-[40px] md:leading-[1.02] lg:text-[50px]">The only technology you need for real-estate business.</h1>
          <div className="mt-7 flex justify-center gap-2 max-[380px]:mt-5 max-[380px]:gap-1.5 md:justify-start lg:gap-5">
            <BrokerLink className={`${HERO_BUTTON} bg-white text-black hover:bg-white/90 lg:min-w-[178px]`}>Register</BrokerLink>
            <Link href={REALTOR_PATHS.demo} className={`${HERO_BUTTON} text-white hover:bg-white/15 lg:min-w-[166px]`}>Schedule Demo</Link>
          </div>
          {/* NAR-India partner mark: its name is written in white here, as the logo file's own text is black. */}
          <div className="mt-7 flex items-center justify-center gap-3 max-[380px]:mt-5 md:mt-8 md:justify-start">
            <span className="flex items-center gap-2" role="img" aria-label="National Association of Realtors – India">
              <NarLogo compact className="h-12 w-auto max-[380px]:h-10" />
              <span aria-hidden className="text-left text-[11px] leading-[1.15] font-extrabold tracking-wide uppercase">National<br />Association of<br />Realtors – India</span>
            </span>
            <span aria-hidden className="h-14 w-px bg-white/50" />
            <span className="text-left text-[15px] leading-[1.2] font-semibold tracking-wide text-[#c9a46a] uppercase">Partner to<br />NAR-India</span>
          </div>
        </div>
      </div>
    </section>
  );
}

function DownloadBand() {
  return (
    <section aria-labelledby="download-rezide" className="mx-auto w-full max-w-[1240px] px-6 py-10 sm:px-14">
      <div className="grid gap-y-6 rounded-[24px] bg-[#242424] p-5 text-white md:grid-cols-2 md:items-center">
        <div className="flex items-center gap-x-4 md:gap-x-11">
          <Image src="/images/realtor-corner/app-qr.jpg" width={100} height={100} alt="QR code to download the Rezide app" className="rounded-[4px] bg-white" />
          <div>
            <h2 id="download-rezide" className="mb-4 text-[17px] font-semibold">Download Rezide</h2>
            <BrokerLink className="flex h-10 items-center justify-center rounded-full bg-white px-6 text-sm font-semibold text-black hover:bg-white/90">Register</BrokerLink>
          </div>
        </div>
        <div className="sm:max-w-[360px] md:justify-self-end">
          <p className="mb-6 text-xs">Find us on iOS and Android. Download our app to find an edge in the real-estate industry</p>
          <div className="flex items-center gap-2 sm:gap-4">
            <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer">
              <Image src="/images/realtor-corner/app-store.png" width={119} height={40} alt="Download on the App Store" />
            </a>
            <a href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer">
              <Image src="/images/realtor-corner/google-play.png" width={119} height={40} alt="Get it on Google Play" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}

/** The realtor home page, also at /realtors/why-rezide. */
export function WhyRezide() {
  return (
    <>
      <Hero />
      <section id="why-rezide" className="mx-auto w-full max-w-[1240px] px-6 py-10 sm:px-14 sm:py-12">
        <p className="text-xs font-bold tracking-[0.14em] text-[#6e7180]">WHY REZIDE</p>
        <h2 className="mt-1 mb-3 text-2xl font-semibold tracking-[-0.5px] sm:text-[30px]">Realtor superpowers to run your business</h2>
        <p className="mb-6 max-w-[760px] text-sm leading-6 text-[#545a66] sm:text-base">{WHAT_IS_REZIDE}</p>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(([Icon, title, body]) => (
            <article key={title} className="flex min-h-[175px] flex-col justify-center rounded-[16px] border-[1.5px] border-[#d9dde6] p-5">
              <div className="grid size-11 place-items-center rounded-[14px] bg-[#edeff7] shadow-[3px_3px_0_black]"><Icon className="size-5" strokeWidth={1.8} aria-hidden /></div>
              <h3 className="mt-4 text-base leading-6 font-semibold">{title}</h3>
              <p className="mt-1 text-sm leading-5 font-medium tracking-[-0.1px] text-[#6e7180]">{body}</p>
            </article>
          ))}
        </div>
      </section>
      <DownloadBand />
      <section className="bg-[#eef0f8]">
        <div className="mx-auto grid max-w-[1240px] grid-cols-1 gap-10 px-6 py-8 sm:px-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)] lg:gap-[100px]">
          <div className="min-w-0">
            <h2 className="mb-5 text-[30px] leading-tight font-bold tracking-[-0.6px] text-[#090a0d] md:text-[32px]">Frequently Asked Questions</h2>
            <FaqList items={HOME_FAQS} />
          </div>
          <div className="self-start rounded-[16px] border border-[#e1e3eb] bg-white p-5 pt-6 shadow-[0_5px_18px_rgba(24,29,45,0.1)]">
            <h2 className="mb-4 text-[21px] leading-6 font-semibold">Got questions? Get a callback</h2>
            <CallbackForm />
          </div>
        </div>
      </section>
    </>
  );
}
