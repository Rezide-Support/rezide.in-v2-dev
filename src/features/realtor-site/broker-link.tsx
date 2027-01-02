"use client";

import { useEffect, useSyncExternalStore, type ComponentProps } from "react";
import { BROKER_APP_URLS, getBrokerAppUrl } from "@/lib/realtor-corner";
import { brokerUrl, currentCampaign, rememberCampaign, subscribeCampaign } from "./campaign";

type Props = Omit<ComponentProps<"a">, "href"> & { path?: string; params?: Record<string, string | undefined> };

/**
 * A link to Broker Corner (sign-in, by default), carrying the visitor's coupon and utm tags. Rendered on the server as
 * the plain production link, so it works before the page is interactive.
 */
export function BrokerLink({ path = "/login", params, ...props }: Props) {
  const href = useSyncExternalStore(
    subscribeCampaign,
    () => brokerUrl(getBrokerAppUrl(window.location.hostname), path, params, currentCampaign()),
    () => brokerUrl(BROKER_APP_URLS.production, path, params),
  );
  return <a {...props} href={href} />;
}

/** Keeps the campaign tags of the address a visitor arrived on. Renders nothing. */
export function CampaignKeeper() {
  useEffect(rememberCampaign, []);
  return null;
}
