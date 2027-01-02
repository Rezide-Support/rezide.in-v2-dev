"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { pathAfterSignOut } from "@/lib/api/auth-redirect";
import { LogOut } from "lucide-react";
import { DropdownMenu as DropdownMenuPrimitive } from "radix-ui";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatPhone, initials } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useSessionStore } from "@/stores/session";
import type { Session } from "@/types/models";
import { COMPACT_ICONS, OWNER_MENU, SEEKER_MENU, type AccountTab } from "./account-menu-items";
import { accountHref, isOwnerAccountPath } from "./account-routes";

/** Profile and Settings close the menu for both views, after the Seeker or Owner pages. */
const FOOTER = SEEKER_MENU.filter(([id]) => id === "profile" || id === "settings");
const SEEKER_PAGES = SEEKER_MENU.filter(([id]) => id !== "profile" && id !== "settings");
const VIEWS = [
  { value: "seeker", label: "Home Seeker" },
  { value: "owner", label: "Home Owner" },
] as const;

const ROW = "my-1 h-11 cursor-pointer gap-3 rounded-[10px] px-3 text-[15px] font-medium text-black focus:bg-rez-cloud focus:text-black";

/**
 * The signed-in customer's account menu, opened from their initials in the header (as on rezide.in
 * v1): Home Seeker / Home Owner switch, that view's pages, then Profile, Settings and Logout.
 */
export function AccountMenu({ session }: { session: Session }) {
  const name = `${session.user.firstName} ${session.user.lastName}`;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex items-center rounded-full transition-opacity outline-none hover:opacity-85 focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-2 md:order-last"
        aria-label={`Your account: ${name}`}
      >
        <span className="flex size-9 items-center justify-center rounded-full bg-black text-[13px] font-bold text-rez-full-white md:text-xs">
          {initials(name)}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-[min(300px,calc(100vw-32px))] rounded-[14px] border border-rez-smoke bg-white p-2 shadow-rez-md">
        <AccountMenuItems session={session} name={name} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Mounted only while the menu is open, so each opening starts on the view of the current page. */
function AccountMenuItems({ session, name }: { session: Session; name: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const signOut = useSessionStore((s) => s.signOut);
  const [owner, setOwner] = useState(() => isOwnerAccountPath(pathname));
  const pages = owner ? OWNER_MENU : SEEKER_PAGES;

  const link = ([id, label]: [AccountTab, string, unknown]) => {
    const href = accountHref(id, owner);
    const on = pathname === href || (id === "profile" && pathname === "/dashboard/profile/form");
    const ItemIcon = COMPACT_ICONS[id];
    return (
      <DropdownMenuItem key={id} asChild className={cn(ROW, on && "bg-rez-cloud font-bold")}>
        <Link href={href} aria-current={on ? "page" : undefined}>
          {ItemIcon && <ItemIcon size={18} strokeWidth={1.8} aria-hidden />}
          {label}
        </Link>
      </DropdownMenuItem>
    );
  };

  return (
    <>
      <DropdownMenuLabel className="flex flex-col gap-0.5 px-3 pt-1.5 pb-2.5">
        <span className="truncate text-[15px] font-semibold text-black">{name}</span>
        <span className="text-[13px] font-normal text-rez-graphite">{formatPhone(session.user.phone)}</span>
      </DropdownMenuLabel>
      {/* Menu radio items, not a Segmented control: the menu's arrow keys reach them, and picking one keeps the menu open. */}
      <DropdownMenuPrimitive.RadioGroup
        aria-label="Account view"
        value={owner ? "owner" : "seeker"}
        onValueChange={(value) => setOwner(value === "owner")}
        className="mb-1 grid grid-cols-2 gap-1 rounded-full border border-rez-smoke bg-white p-1"
      >
        {VIEWS.map((view) => (
          <DropdownMenuPrimitive.RadioItem
            key={view.value}
            value={view.value}
            onSelect={(event) => event.preventDefault()}
            className="flex h-9 cursor-pointer items-center justify-center rounded-full px-2 text-sm font-medium whitespace-nowrap text-black outline-none select-none data-highlighted:bg-rez-cloud data-[state=checked]:bg-black data-[state=checked]:text-rez-full-white"
          >
            {view.label}
          </DropdownMenuPrimitive.RadioItem>
        ))}
      </DropdownMenuPrimitive.RadioGroup>
      {pages.map(link)}
      <DropdownMenuSeparator className="mx-0 my-1.5 bg-rez-smoke" />
      {FOOTER.map(link)}
      <DropdownMenuItem
        className={ROW}
        onSelect={() => {
          signOut();
          // Stay on a public page (it re-renders as signed out); leave private pages for home.
          const target = pathAfterSignOut(pathname);
          if (target) router.push(target);
        }}
      >
        <LogOut size={18} strokeWidth={1.8} aria-hidden />
        Logout
      </DropdownMenuItem>
    </>
  );
}
