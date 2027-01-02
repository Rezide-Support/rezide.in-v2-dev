import { cn } from "@/lib/utils";

/* Shared by the site header and the realtor header (features/realtor-site), so their text, icons and logo stay the same size. */

/** Logo height in px: phones, then from the `sm` width up. */
export const HEADER_LOGO = { phone: 16, wide: 20 } as const;
export const HEADER_ICON = 20;
/** "Sign in" as text. */
export const signInLink = "h-9 items-center rounded-full border border-rez-smoke px-3.5 text-[13px] font-semibold hover:bg-rez-cloud";

/** A link in the desktop bar. */
export const navLink = (active: boolean) =>
  cn(
    // Tighter on narrower screens so the five links never run over the city divider or the account buttons.
    "relative flex h-12 items-center px-3 text-[13px] tracking-[0.06em] uppercase transition-colors md:text-xs lg:px-2 xl:px-3 min-[1536px]:px-4",
    active ? "font-bold text-black" : "font-medium text-rez-graphite hover:text-black",
  );
/** The line under the current one. */
export const navUnderline = (active: boolean) =>
  cn(
    "absolute inset-x-3 bottom-[9px] h-[3px] origin-center rounded-full bg-rez-mocaccino transition-transform duration-300 ease-rez lg:inset-x-2 xl:inset-x-3 min-[1536px]:inset-x-4",
    active ? "scale-x-100" : "scale-x-0",
  );
/** A link in the phone menu. */
export const menuLink = (active: boolean) =>
  cn("flex h-12 items-center rounded-full px-4 text-[13px] tracking-[0.06em] uppercase hover:bg-rez-cloud", active ? "bg-rez-cloud font-bold" : "font-medium");
