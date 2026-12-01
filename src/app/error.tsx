"use client"; // Error boundaries must be Client Components.

import { useEffect } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

/**
 * Shown when a page outside the site layout (sign-in, sign-up, dashboard) fails to render.
 * Styled like the not-found page. Site pages have their own: src/app/(site)/error.tsx.
 */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main" role="alert" className="flex flex-1 flex-col items-center justify-center gap-6 bg-rez-cloud px-4 py-24 text-center">
      <Link href="/" aria-label="Rezide home">
        <Logo height={28} />
      </Link>
      <h1 className="text-[32px] leading-tight font-semibold tracking-[-0.02em] md:text-[44px]">Something went wrong.</h1>
      <p className="max-w-md text-[15px] text-rez-graphite">This page couldn’t be loaded right now. Please try again in a moment.</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => retry()}>Try again</Button>
        <Button asChild variant="secondary">
          <Link href="/">Go home</Link>
        </Button>
      </div>
    </main>
  );
}
