"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** About has its own fixed logo and no shared navigation or footer. */
export function SiteChromeSwitch({ children }: { children: ReactNode }) {
  return usePathname() === "/about" ? null : children;
}
