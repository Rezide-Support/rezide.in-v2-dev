import Link from "next/link";
import Image from "next/image";
import { FOOTER_COLUMNS } from "@/lib/navigation";
import { cn } from "@/lib/utils";
import { release, version } from "@/version.json";
import { HomeFooterVersion } from "./home-footer-version";

/** Shared Figma footer for every public page. */
export function SiteFooter() {
  return (
    <footer className="relative bg-black px-5 py-10 text-white sm:px-8 lg:px-[60px] lg:py-20">
      {/* Phones: one column. Tablets: brand | links, copyright below. Laptops up: brand | links, copyright under the brand. */}
      <div className="mx-auto grid max-w-[1320px] gap-10 md:grid-cols-[minmax(0,317px)_minmax(0,1fr)] md:gap-x-12 lg:grid-cols-[minmax(260px,317px)_minmax(0,756px)] lg:justify-between lg:gap-12">
        <div className="flex max-w-[317px] flex-col gap-3 text-sm font-medium text-[#afafaf] sm:text-base">
          <Link href="/" aria-label="Rezide home" className="block w-fit">
            {/* Eager: on short pages the logo is the largest thing on screen (Next.js warns when it loads lazily).
                Low priority: on every other page it is far below the fold, so it is not preloaded and doesn't
                compete with the page's hero image (PERF-42). */}
            <Image src="/images/footer-logo-640.png" alt="Rezide" width={251} height={66} loading="eager" fetchPriority="low" className="w-[251px] max-w-full" style={{ height: "auto" }} />
          </Link>
          <p className="leading-normal">The only place for you to browse 100% trusted and authentic properties.</p>
          {/* Phones and tablets show it centred below the links instead (Figma). */}
          <p className="leading-normal max-lg:hidden">© 2026 Rezide. All rights reserved.</p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-3 lg:gap-x-20">
          {FOOTER_COLUMNS.map((column, index) => (
            // An empty group keeps its place in the laptop layout, but below that it would leave a hole in the two columns.
            <ul key={index} className={cn("flex min-w-0 flex-col gap-2.5 text-sm font-medium sm:text-base lg:p-2.5", index === 0 && "lg:pl-8", column.length === 0 && "max-lg:hidden")}>
              {column.map(link => (
                <li key={link.label} className="leading-normal">
                  {link.href ? (
                    // Few visitors open these, so they load on a click, not for everyone who scrolls this far.
                    <Link href={link.href} prefetch={false} className="block hover:text-rez-mocaccino">{link.label}</Link>
                  ) : (
                    <span title="Content not yet published" className="block">{link.label}<span className="sr-only"> (coming soon)</span></span>
                  )}
                </li>
              ))}
            </ul>
          ))}
        </nav>
        <p className="text-center text-sm leading-normal font-medium text-[#afafaf] sm:text-base md:col-span-2 lg:hidden">© 2026 Rezide. All rights reserved.</p>
      </div>
      <HomeFooterVersion release={release} version={version} />
    </footer>
  );
}
/** One-line footer for the customer workspace (account, listing wizard), as in the prototype. */
export function SlimFooter() {
  return (
    <footer className="bg-black px-4 py-6 text-sm text-rez-full-white md:px-8">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <p>© 2026 Rezide. Powering India&apos;s Leading Realtors.</p>
        <p className="text-rez-steel">Customer account · sample data</p>
      </div>
    </footer>
  );
}
