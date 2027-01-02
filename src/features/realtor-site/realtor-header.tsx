"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { MenuIcon } from "lucide-react";
import { Icon } from "@/components/brand/icon";
import { Logo } from "@/components/brand/logo";
import { HEADER_ICON, HEADER_LOGO, menuLink, navLink, navUnderline, signInLink } from "@/components/layout/nav-styles";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { BrokerLink } from "./broker-link";
import { REALTOR_NAV, REALTOR_PATHS, isRealtorNavActive } from "./paths";

/** Header of the public realtor pages. `pathname` is "" while the address streams in. */
export function RealtorHeaderBar({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-50 border-b border-rez-smoke bg-white">
      <div className="mx-auto flex h-16 max-w-[1344px] items-center justify-between gap-4 px-4 md:px-8">
        <Link href={REALTOR_PATHS.home} aria-label="Rezide for realtors" className="shrink-0 text-black">
          <Logo height={HEADER_LOGO.phone} className="sm:hidden" />
          <Logo height={HEADER_LOGO.wide} className="hidden sm:block" />
        </Link>
        <nav aria-label="Primary" className="hidden lg:block">
          <ul className="flex items-center gap-1 whitespace-nowrap">
            {REALTOR_NAV.map((item) => {
              const active = isRealtorNavActive(item.match, pathname);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(navLink(active), "keepCase" in item && "normal-case")}
                  >
                    {item.label}
                    <span aria-hidden className={navUnderline(active)} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <BrokerLink className={cn("flex gap-1.5", signInLink)}>
            <Icon name="user" size={HEADER_ICON} className="hidden md:block" />
            Sign in
          </BrokerLink>
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="secondary" aria-label="Open menu" className="size-9 border-black bg-black px-0 text-white hover:bg-black/85 lg:hidden">
                <MenuIcon className="size-[18px]" aria-hidden />
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[min(340px,100vw)] p-0">
              <SheetHeader className="border-b border-rez-smoke p-6">
                <SheetTitle>Menu</SheetTitle>
                <SheetDescription className="sr-only">Pages for realtors</SheetDescription>
              </SheetHeader>
              <nav aria-label="Menu" className="p-3">
                <ul className="flex flex-col gap-1">
                  {REALTOR_NAV.map((item) => {
                    const active = isRealtorNavActive(item.match, pathname);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={() => setOpen(false)}
                          aria-current={active ? "page" : undefined}
                          className={cn(menuLink(active), "keepCase" in item && "normal-case")}
                        >
                          {item.label}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}

export function RealtorHeader() {
  return <RealtorHeaderBar pathname={usePathname()} />;
}
