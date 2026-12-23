"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const getHostname = () => window.location.hostname.toLowerCase();
const getServerHostname = () => "";

export function HomeFooterVersion({ version }: { version: number }) {
  const pathname = usePathname();
  const hostname = useSyncExternalStore(subscribe, getHostname, getServerHostname);
  const liveDomain = hostname === "rezide.in" || hostname === "www.rezide.in";

  if (pathname !== "/" || !hostname || liveDomain) return null;

  return <small className="absolute right-4 bottom-1 text-xs text-[#afafaf]">{version}</small>;
}
