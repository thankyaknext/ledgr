import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Clock,
  CalendarDays,
  ClipboardList,
  Users,
  MapPin,
  Settings,
  Cog,
  ShieldAlert,
  UserCheck,
  Hammer,
} from "lucide-react";
import type { AppRole } from "@/lib/auth/roles";
import { atLeast } from "@/lib/auth/roles";
import { isPathEnabled } from "@/lib/features";

/** Mark items whose pages are switched off in the current mode. */
export function withMode(items: NavItem[]): NavItem[] {
  return items.map((i) => ({ ...i, disabled: !isPathEnabled(i.href) }));
}

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  match?: string; // prefix used for active state
  /** Shown greyed out and not clickable (trial mode). */
  disabled?: boolean;
}

export interface NavGroup {
  label?: string;
  items: NavItem[];
}

export function coreNav(): NavItem[] {
  return [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/clock", label: "Clock", icon: Clock },
    { href: "/timesheet", label: "My timesheet", icon: CalendarDays },
    { href: "/orders", label: "Work orders", icon: ClipboardList, match: "/orders" },
  ];
}

export function supervisionNav(role: AppRole): NavItem[] {
  if (!atLeast(role, "supervisor")) return [];
  return [
    { href: "/team", label: "Who's in", icon: UserCheck },
    { href: "/review", label: "Time review", icon: ShieldAlert },
  ];
}

export function adminNav(role: AppRole): NavItem[] {
  if (!atLeast(role, "admin")) return [];
  return [
    { href: "/admin/users", label: "Users", icon: Users },
    { href: "/admin/sites", label: "Sites & geofence", icon: MapPin },
    { href: "/admin/machines", label: "Machines", icon: Cog },
    { href: "/admin/tools", label: "Tools", icon: Hammer },
    { href: "/admin/settings", label: "Settings", icon: Settings },
  ];
}
