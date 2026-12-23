import {
  CalendarDays,
  Eye,
  FileText,
  Heart,
  Settings,
  Share2,
  Tag,
  ThumbsDown,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import type { IconName } from "@/components/brand/icon";
import type { ActivityTab } from "@/services/account";

/*
 * The customer account menu: one list for the account page's sidebar and the header's account
 * dropdown, so both always offer the same pages. Kept apart from the sidebar so the header loads
 * only these lists, not the sidebar and its queries.
 */

export type AccountTab = ActivityTab | "visits" | "offers" | "listings" | "profile" | "settings";

export const SEEKER_MENU: [AccountTab, string, IconName][] = [
  ["viewed", "Viewed", "compass"],
  ["shared", "Shared", "share"],
  ["shortlisted", "Shortlisted", "star"],
  ["visits", "Visits", "map-pin"],
  ["offers", "Offers", "bag"],
  ["rejected", "Rejected", "x"],
  ["profile", "Profile", "user"],
  ["settings", "Settings", "settings"],
];
export const OWNER_MENU: [AccountTab, string, IconName][] = [
  // ["listings", "My Listings", "file-text"], // Temporarily disabled; retain for later.
  ["visits", "Visits", "map-pin"],
  ["offers", "Offers", "bag"],
];

/** Line icons for the compact sidebar and the header dropdown. */
export const COMPACT_ICONS: Partial<Record<AccountTab, LucideIcon>> = {
  viewed: Eye,
  shared: Share2,
  shortlisted: Heart,
  visits: CalendarDays,
  offers: Tag,
  rejected: ThumbsDown,
  listings: FileText,
  profile: UserRound,
  settings: Settings,
};
