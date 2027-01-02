import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { BrokerLink } from "./broker-link";
import { REALTOR_PATHS } from "./paths";

const COLUMNS = [
  [
    { label: "Why Rezide", href: REALTOR_PATHS.home },
    { label: "Ai-R", href: REALTOR_PATHS.aiR },
    { label: "All Features", href: REALTOR_PATHS.features },
    { label: "Pricing", href: REALTOR_PATHS.pricing },
  ],
  [
    { label: "About Us", href: "/about" },
    // { label: "Learning Center", href: REALTOR_PATHS.learning },
    { label: "Schedule Demo", href: REALTOR_PATHS.demo },
    { label: "Contact Sales", href: REALTOR_PATHS.sales },
  ],
  [
    { label: "Terms Of Use", href: REALTOR_PATHS.terms },
    { label: "Privacy Policy", href: REALTOR_PATHS.privacy },
  ],
];

export function RealtorFooter() {
  return (
    <footer className="bg-black px-4 pt-6 pb-4 text-white md:px-8">
      <div className="mx-auto grid max-w-[1280px] gap-8 md:grid-cols-2">
        <div className="hidden md:block">
          <Logo height={24} />
          <p className="mt-3 mb-5 text-sm font-medium text-[#afafaf]">
            A seamless experience to customers, through
            <br />a network of empowered brokers.
          </p>
          <BrokerLink className="inline-flex h-10 items-center rounded-full bg-white px-6 text-sm font-semibold text-black hover:bg-white/90">Register</BrokerLink>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-3 gap-x-5 md:gap-x-8">
          {COLUMNS.map((links) => (
            <ul key={links[0].href} className="grid content-start gap-4">
              {links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-sm font-medium hover:text-rez-mocaccino">{link.label}</Link>
                </li>
              ))}
            </ul>
          ))}
        </nav>
      </div>
      <p className="mt-10 text-center text-xs font-medium text-[#afafaf]">© 2026 Rezide. All rights reserved.</p>
    </footer>
  );
}
