"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Clock, PenLine, ClipboardList, ClipboardCheck, Menu, PanelLeftClose, PanelLeftOpen, LogOut, ChevronDown, User } from "lucide-react";
import { cn, initials } from "@/lib/utils";
import { APP_NAME } from "@/lib/config";
import type { AppRole } from "@/lib/auth/roles";
import { ROLE_LABEL } from "@/lib/auth/roles";
import { getDepartmentModule } from "@/features/registry";
import { coreNav, supervisionNav, adminNav, withMode, type NavItem } from "./nav-config";
import { CHECKLIST_ONLY, DISABLED_HINT } from "@/lib/features";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/features/auth/sign-out";
import { Logo } from "./logo";
import { ThemeToggle } from "./theme-toggle";

export interface ShellProps {
  orgName: string;
  userName: string;
  email: string;
  role: AppRole;
  departmentKeys: string[];
  reviewCount: number;
  children: React.ReactNode;
}

function isActive(pathname: string, item: NavItem): boolean {
  const base = item.match ?? item.href;
  return pathname === item.href || (base !== "/" && pathname.startsWith(base + "/")) || pathname === base;
}

function NavList({ items, pathname, collapsed, onNavigate, badge }: {
  items: NavItem[];
  pathname: string;
  collapsed?: boolean;
  onNavigate?: () => void;
  badge?: Record<string, number>;
}) {
  return (
    <ul className="space-y-0.5">
      {items.map((item) => {
        const active = isActive(pathname, item);
        const Icon = item.icon;
        const count = badge?.[item.href];
        if (item.disabled) {
          return (
            <li key={item.href}>
              <span
                aria-disabled="true"
                title={`${item.label}: ${DISABLED_HINT}`}
                className={cn("flex h-10 cursor-not-allowed items-center gap-2.5 rounded-md px-2.5 text-sm text-subtle opacity-60 lg:h-9", collapsed && "justify-center px-0")}
              >
                <Icon className="size-4 shrink-0" aria-hidden />
                {!collapsed ? <span className="truncate">{item.label}</span> : <span className="sr-only">{item.label} ({DISABLED_HINT})</span>}
              </span>
            </li>
          );
        }
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              title={collapsed ? item.label : undefined}
              className={cn(
                "flex h-10 items-center gap-2.5 rounded-md px-2.5 text-sm transition-colors lg:h-9",
                active ? "bg-surface-2 font-medium text-text" : "text-muted hover:bg-surface-2 hover:text-text",
                collapsed && "justify-center px-0",
              )}
            >
              <Icon className={cn("size-4 shrink-0", active ? "text-accent" : "")} aria-hidden />
              {!collapsed ? <span className="truncate">{item.label}</span> : <span className="sr-only">{item.label}</span>}
              {count && !collapsed ? (
                <span className="ml-auto rounded-sm bg-warning-soft px-1.5 text-xs font-medium text-warning tabular">{count}</span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function NavGroups({ role, departmentKeys, pathname, collapsed, onNavigate, reviewCount }: {
  role: AppRole;
  departmentKeys: string[];
  pathname: string;
  collapsed?: boolean;
  onNavigate?: () => void;
  reviewCount: number;
}) {
  const departments: NavItem[] = departmentKeys
    .map((k) => getDepartmentModule(k))
    .filter((m) => m !== undefined)
    .map((m) => ({ href: m.basePath, label: m.name, icon: m.icon, match: m.basePath }));
  const groups: { label?: string; items: NavItem[] }[] = [
    { items: withMode(coreNav()) },
    { label: "Departments", items: withMode(departments) },
    { label: "Supervision", items: withMode(supervisionNav(role)) },
    { label: "Admin", items: withMode(adminNav(role)) },
  ];
  return (
    <div className="space-y-5">
      {groups
        .filter((g) => g.items.length > 0)
        .map((g, i) => (
          <div key={g.label ?? i}>
            {g.label && !collapsed ? (
              <div className="mb-1 px-2.5 text-xs font-medium text-muted">{g.label}</div>
            ) : null}
            {g.label && collapsed ? <div className="mx-2 mb-2 h-px bg-border" /> : null}
            <NavList
              items={g.items}
              pathname={pathname}
              collapsed={collapsed}
              onNavigate={onNavigate}
              badge={{ "/review": reviewCount }}
            />
          </div>
        ))}
    </div>
  );
}

function UserMenu({ userName, email, role, orgName, compact }: { userName: string; email: string; role: AppRole; orgName: string; compact?: boolean }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex h-10 items-center gap-2 rounded-md px-1.5 text-sm hover:bg-surface-2"
        aria-label="Account menu"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">
          {initials(userName, email)}
        </span>
        {!compact ? (
          <>
            <span className="hidden max-w-40 truncate font-medium sm:inline">{userName || email}</span>
            <ChevronDown className="hidden size-4 text-muted sm:inline" aria-hidden />
          </>
        ) : null}
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel>
          <div className="font-medium text-text">{userName || email}</div>
          <div className="truncate">{email}</div>
          <div className="mt-1">{ROLE_LABEL[role]} · {orgName}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/account"><User /> Account</Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

const COLLAPSE_KEY = "sl.sidebar.collapsed";

export function AppShell({ orgName, userName, email, role, departmentKeys, reviewCount, children }: ShellProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = React.useState(false);
  const [menuOpen, setMenuOpen] = React.useState(false);

  React.useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) === "1");
    } catch {
      /* storage unavailable */
    }
  }, []);

  const toggle = () => {
    setCollapsed((c) => {
      try {
        window.localStorage.setItem(COLLAPSE_KEY, c ? "0" : "1");
      } catch {
        /* ignore */
      }
      return !c;
    });
  };

  const logHref = departmentKeys.length === 1 ? (getDepartmentModule(departmentKeys[0]!)?.basePath ?? "/log") : "/log";
  const tabs = CHECKLIST_ONLY
    ? [{ href: "/turning/checklist", label: "Lathes", icon: ClipboardCheck, match: "/turning/checklist" }]
    : [
        { href: "/clock", label: "Clock", icon: Clock, match: "/clock" },
        { href: logHref, label: "Log", icon: PenLine, match: "/log" },
        { href: "/orders", label: "Orders", icon: ClipboardList, match: "/orders" },
      ];

  return (
    <div className="min-h-dvh bg-canvas">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-canvas focus:px-3 focus:py-2 focus:shadow-pop">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-border bg-surface transition-[width] duration-150 lg:flex",
          collapsed ? "w-[60px]" : "w-[var(--sl-sidebar-w)]",
        )}
        aria-label="Main navigation"
      >
        <div className={cn("flex h-[var(--sl-topbar-h)] items-center gap-2 px-3", collapsed && "justify-center px-0")}>
          <Logo collapsed={collapsed} />
        </div>
        <nav className="flex-1 overflow-y-auto px-2 pb-4 pt-2 scrollbar-thin">
          <NavGroups role={role} departmentKeys={departmentKeys} pathname={pathname} collapsed={collapsed} reviewCount={reviewCount} />
        </nav>
        <div className="border-t border-border p-2">
          <button
            type="button"
            onClick={toggle}
            className={cn("flex h-9 w-full items-center gap-2 rounded-md px-2.5 text-sm text-muted hover:bg-surface-2 hover:text-text", collapsed && "justify-center px-0")}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            {!collapsed ? "Collapse" : null}
          </button>
        </div>
      </aside>

      <div className={cn("flex min-h-dvh min-w-0 flex-col transition-[padding] duration-150", collapsed ? "lg:pl-[60px]" : "lg:pl-[var(--sl-sidebar-w)]")}>
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex h-[var(--sl-topbar-h)] items-center justify-between gap-3 border-b border-border bg-canvas/95 px-4 backdrop-blur supports-[backdrop-filter]:bg-canvas/80 lg:px-6">
          <div className="flex min-w-0 items-center gap-2">
            <div className="lg:hidden">
              <Logo compact />
            </div>
            <span className="hidden text-sm text-muted lg:inline" aria-hidden>Organization</span>
            <span className="truncate text-sm font-medium" title={orgName}>{orgName}</span>
          </div>
          <div className="flex items-center gap-1">
            <ThemeToggle />
            <UserMenu userName={userName} email={email} role={role} orgName={orgName} />
          </div>
        </header>

        <main id="main" className="mx-auto w-full min-w-0 max-w-6xl flex-1 px-4 pb-[calc(var(--sl-tabbar-h)+env(safe-area-inset-bottom)+24px)] pt-5 sm:pt-6 lg:px-8 lg:pb-12">
          {children}
        </main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label="Quick navigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-canvas/95 backdrop-blur safe-bottom lg:hidden"
      >
        <ul className={cn("grid h-[var(--sl-tabbar-h)]", CHECKLIST_ONLY ? "grid-cols-2" : "grid-cols-4")}>
          {tabs.map((t) => {
            const active = pathname === t.href || pathname.startsWith(t.match + "/") || pathname === t.match;
            const Icon = t.icon;
            return (
              <li key={t.label}>
                <Link
                  href={t.href}
                  aria-current={active ? "page" : undefined}
                  className={cn("flex h-full flex-col items-center justify-center gap-1 text-xs font-medium", active ? "text-accent" : "text-muted")}
                >
                  <Icon className="size-6" aria-hidden />
                  {t.label}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="flex h-full w-full flex-col items-center justify-center gap-1 text-xs font-medium text-muted"
              aria-haspopup="dialog"
            >
              <Menu className="size-6" aria-hidden />
              Menu
              {reviewCount > 0 ? <span className="sr-only">({reviewCount} entries to review)</span> : null}
            </button>
          </li>
        </ul>
      </nav>

      <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
        <DialogContent title={APP_NAME} description={orgName} side="left" className="bg-surface">
          <NavGroups role={role} departmentKeys={departmentKeys} pathname={pathname} onNavigate={() => setMenuOpen(false)} reviewCount={reviewCount} />
          <div className="mt-6 border-t border-border pt-4">
            <form action={signOut}>
              <button type="submit" className="flex h-11 w-full items-center gap-2.5 rounded-md px-2.5 text-sm text-muted hover:bg-surface-2 hover:text-text">
                <LogOut className="size-4" aria-hidden /> Sign out
              </button>
            </form>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
