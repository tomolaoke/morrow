import type { ComponentType } from "react";
import {
  ActionsIcon,
  AskIcon,
  CommunityIcon,
  InboxIcon,
  SettingsIcon,
  SourcesIcon,
  TodayIcon,
} from "@/components/ui/icons";

export type NavItem = {
  href: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
  /** Which workspace count to surface as a badge, if any. */
  badge?: "needsAttention" | "unanalyzed";
};

/**
 * Primary navigation.
 *
 * Ordered by the product loop: capture (Inbox) feeds understanding, which
 * feeds action. Today leads because it is the reason to open Morrow at all.
 */
export const NAV_ITEMS: NavItem[] = [
  { href: "/today", label: "Today", icon: TodayIcon, badge: "needsAttention" },
  { href: "/inbox", label: "Inbox", icon: InboxIcon, badge: "unanalyzed" },
  { href: "/actions", label: "Actions", icon: ActionsIcon },
  { href: "/ask", label: "Ask Morrow", icon: AskIcon },
  { href: "/sources", label: "Sources", icon: SourcesIcon },
  { href: "/community", label: "Community", icon: CommunityIcon },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

/** True when `pathname` is within `href`, so nested routes stay highlighted. */
export function isActiveRoute(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
