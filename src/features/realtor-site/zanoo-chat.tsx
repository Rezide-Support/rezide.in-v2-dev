"use client";

import Script from "next/script";
import { useEffect } from "react";

const WIDGET_ID = "wc_nzrwm8ytll9DHkjU7B2f";

type ZanooFn = ((command: string) => void) & { q?: IArguments[] };
declare global {
  interface Window {
    Zanoo?: ZanooFn;
  }
}

/** Queues a command until the loader is there; it runs the queue once the chat is ready. */
function zanoo(command: "show" | "hide") {
  if (!window.Zanoo) {
    const queue: ZanooFn = function () {
      // eslint-disable-next-line prefer-rest-params -- the loader reads each queued call's `arguments`
      (queue.q ??= []).push(arguments);
    };
    window.Zanoo = queue;
  }
  window.Zanoo(command);
}

/**
 * The Zanoo web chat, on the realtor pages only: the loader adds its own fixed frame to the page, so leaving them hides it.
 * Zanoo shows it only on the domains it allows, so it doesn't appear on localhost.
 */
export function ZanooChat() {
  useEffect(() => {
    zanoo("show");
    return () => zanoo("hide");
  }, []);
  return <Script id="zanoo-widget-loader" src="https://widget.zanoo.in/loader.js" strategy="afterInteractive" data-zanoo-widget={WIDGET_ID} />;
}
