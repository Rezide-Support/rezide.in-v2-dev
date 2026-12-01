"use client"; // Error boundaries must be Client Components.

import { useEffect } from "react";
import "./globals.css";

/**
 * Last resort: shown when the root layout itself fails. It replaces the whole document, so it
 * brings its own <html> and <body> and the global styles (Next.js doesn't apply the root layout
 * here). Kept dependency-free so it still renders when the app's own components are the problem.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en-IN">
      <body className="flex min-h-screen flex-col items-center justify-center gap-6 bg-rez-cloud px-4 text-center font-sans">
        <title>Something went wrong · Rezide</title>
        <h1 className="text-[32px] leading-tight font-semibold tracking-[-0.02em]">Something went wrong.</h1>
        <p className="max-w-md text-[15px] text-rez-graphite">Rezide couldn’t be loaded right now. Please try again in a moment.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" onClick={() => retry()} className="h-11 rounded-full bg-black px-6 text-sm font-semibold text-white">
            Try again
          </button>
          {/* A full page load, not client navigation: the app shell itself failed. */}
          {/* eslint-disable-next-line @next/next/no-location-assign-relative-destination -- the router may be what failed */}
          <button type="button" onClick={() => window.location.assign("/")} className="h-11 rounded-full border border-black px-6 text-sm font-semibold">
            Go home
          </button>
        </div>
      </body>
    </html>
  );
}
