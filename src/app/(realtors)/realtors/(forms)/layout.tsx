import type { ReactNode } from "react";

/** Schedule demo and Contact sales: the form alone, without the header and footer. */
export default function RealtorFormsLayout({ children }: { children: ReactNode }) {
  return <main id="main" className="flex min-w-0 flex-1 flex-col bg-[#edeff7] text-black">{children}</main>;
}
