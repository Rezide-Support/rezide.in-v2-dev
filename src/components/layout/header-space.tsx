"use client";

import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { cn } from "@/lib/utils";

/**
 * The heights of SiteHeader: the 65px bar, then on phones and small tablets the 44px city bar.
 * On phones /brokers has a taller bar, and team pages have no city bar.
 */
function Space({ pathname = "" }: { pathname?: string }) {
  return (
    <div aria-hidden data-header-space className="shrink-0 bg-white">
      <div className={cn("h-[65px] border-b border-rez-smoke", pathname === "/brokers" && "max-sm:h-[77px]")} />
      {!pathname.startsWith("/team/") && <div className="h-11 md:hidden" />}
    </div>
  );
}

function PageSpace() {
  return <Space pathname={usePathname()} />;
}

/**
 * Keeps the header's place while it loads. The server sends the header after the page's content, so
 * without this the content showed at the top and then jumped down (PERF-97). The path is request data
 * on dynamic routes, so those start from the usual heights.
 */
export function HeaderSpace() {
  return (
    <Suspense fallback={<Space />}>
      <PageSpace />
    </Suspense>
  );
}
