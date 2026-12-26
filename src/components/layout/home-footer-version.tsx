"use client";

import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const getHostname = () => window.location.hostname.toLowerCase();
const getServerHostname = () => "";

export function HomeFooterVersion({ release, version }: { release: string; version: number }) {
  const pathname = usePathname();
  const hostname = useSyncExternalStore(subscribe, getHostname, getServerHostname);
  const liveDomain = hostname === "rezide.in" || hostname === "www.rezide.in";

  const isSettings = pathname === "/dashboard/settings";
  const isNonProductionHome = pathname === "/" && !!hostname && !liveDomain;
  if (!isSettings && !isNonProductionHome) return null;

  return <small className="absolute right-4 bottom-1 text-xs text-[#afafaf]">{isSettings ? `${release} · ${version}` : version}</small>;
}
