"use client";

import { useEffect } from "react";

const CALENDLY = "https://calendly.com";
/** Where a demo is booked. */
export const DEMO_CALENDLY_URL = `${CALENDLY}/viraj-rezide/broker-app`;

export function calendlyEmbedUrl({ name, email, host }: { name: string; email: string; host: string }) {
  const query = new URLSearchParams({ embed_domain: host, embed_type: "Inline", hide_gdpr_banner: "1", primary_color: "000000", name, email });
  return `${DEMO_CALENDLY_URL}?${query}`;
}

/** Calendly's own page in a frame, filling the screen: it needs the width for the details and the calendar side by side. */
export function CalendlyBooking({ name, email, onBooked }: { name: string; email: string; onBooked: () => void }) {
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin === CALENDLY && (e.data as { event?: string } | null)?.event === "calendly.event_scheduled") onBooked();
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [onBooked]);
  return <iframe title="Pick a time for your demo" src={calendlyEmbedUrl({ name, email, host: window.location.hostname })} className="fixed inset-0 z-50 size-full border-0 bg-white" />;
}
