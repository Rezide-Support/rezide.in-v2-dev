import { Suspense } from "react";
import { HeaderSpace } from "@/components/layout/header-space";
import { SiteChromeSwitch } from "@/components/layout/site-chrome-switch";
import { SiteHeader } from "@/components/layout/site-header";
import { SignInModal } from "@/features/auth/sign-in-modal";
import { SiteFooter } from "@/components/layout/site-footer";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <Suspense fallback={<HeaderSpace />}>
        <SiteChromeSwitch><SiteHeader /></SiteChromeSwitch>
      </Suspense>
      <main id="main" className="flex flex-1 flex-col">
        {children}
      </main>
      <Suspense fallback={null}>
        <SiteChromeSwitch><SiteFooter /></SiteChromeSwitch>
      </Suspense>
      {/* rezide.in's sign-in popup, opened over any page with ?modal=signIn. */}
      <Suspense fallback={null}>
        <SignInModal />
      </Suspense>
    </>
  );
}
