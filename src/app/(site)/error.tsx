"use client"; // Error boundaries must be Client Components.

import { useEffect } from "react";
import Link from "next/link";
import { ErrorState } from "@/components/common/feedback";
import { Button } from "@/components/ui/button";

/**
 * Shown in place of a site page that failed to render (e.g. the backend timed out), inside the
 * site layout, so the header and footer stay. Without it Next.js replaced the whole page with its
 * plain built-in error screen (incident review FE-13). "Try again" re-fetches and re-renders the page.
 */
export default function SiteError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-24">
      <ErrorState
        className="w-full max-w-xl"
        title="Something went wrong."
        message="This page couldn't be loaded right now. Please try again in a moment."
        onRetry={retry}
      />
      <Button asChild variant="ghost">
        <Link href="/">Go home</Link>
      </Button>
    </div>
  );
}
