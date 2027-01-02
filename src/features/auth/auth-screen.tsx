"use client";

import Link from "next/link";
import { Icon, type IconName } from "@/components/brand/icon";
import { Logo } from "@/components/brand/logo";
import { AuthCard, type AuthMode } from "./auth-card";
import "./auth-screen.css";

const seekerPoints: [IconName, string][] = [
  ["shield-check", "Verified listings and RERA-registered projects"],
  ["search", "Search properties your way"],
  ["bell-off", "No spam calls. Realtors reach you only when you ask."],
  ["star", "Save properties and track visits in one place"],
];

export function AuthScreen({ mode }: { mode: AuthMode }) {
  return (
    <div data-auth={mode} className="mx-auto flex min-h-dvh w-full max-w-[1920px] flex-col bg-white px-5 pt-5 pb-8 text-[#111318] md:px-[3.6%] lg:pt-[1.4vw] lg:pb-[1.5vw]">
      <Link href="/" aria-label="Rezide home" className="flex w-fit flex-col gap-3 text-black lg:gap-[1.25vw]">
        <Logo height={24} className="h-auto w-36 lg:w-[min(11.6vw,224px)]" />
        <span className="text-sm font-medium lg:text-[clamp(14px,1.1vw,21px)]">Real Estate Simplified!</span>
      </Link>
      <main id="main" className="rez-login grid grid-cols-1 gap-10 pt-8 lg:flex-1 lg:grid-cols-[43.3%_53.3%] lg:items-center lg:justify-between lg:gap-0 lg:pt-[1vw]">
        <div className="mx-auto w-full min-w-0 max-w-[480px] lg:mx-0 lg:ml-[4%] lg:w-[82%] lg:max-w-none">
          <AuthCard mode={mode} />
        </div>
        <section className="flex flex-col justify-center rounded-[28px] bg-[#111318] px-6 py-10 text-white sm:px-10 lg:min-h-[min(38vw,730px)] lg:rounded-[2.2vw] lg:px-[6.5%] lg:py-[min(3.65vw,70px)]">
          <p className="text-sm font-semibold tracking-[0.08em] text-[#d6dae2] uppercase lg:text-[clamp(14px,1.08vw,21px)]">For property seekers</p>
          <h2 className="mt-3 text-3xl leading-[1.15] font-bold tracking-[-0.025em] lg:mt-[.75vw] lg:text-[min(2.62vw,50px)]">Genuine listings only.</h2>
          <p className="mt-4 text-base font-semibold text-[#d6dae2] lg:text-[clamp(16px,1.3vw,25px)]">Only available. No fakes. No duplicates.</p>
          <ul className="mt-8 flex flex-col gap-4 lg:mt-[min(2.1vw,40px)] lg:gap-[min(1.35vw,26px)]">
            {seekerPoints.map(([icon, text]) => (
              <li key={text} className="flex items-center gap-4 text-sm leading-snug font-medium tracking-[-0.005em] sm:text-base lg:gap-[min(1.25vw,24px)] lg:text-[clamp(15px,1.25vw,24px)]">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-[#111318] lg:size-[clamp(34px,2.7vw,52px)]">
                  <Icon name={icon} className="size-[54%]" aria-hidden />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </section>
      </main>
    </div>
  );
}
