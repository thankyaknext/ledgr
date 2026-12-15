import * as React from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ViewTab {
  key: string;
  href: string;
  label: string;
  icon?: LucideIcon;
}

/**
 * Row of icon+label views over the same data. Routed (URL keeps the view), so
 * a refresh or a shared link lands on the same view. Scrolls with an edge fade on phones.
 */
export function ViewTabs({ items, active, className, label = "Views" }: { items: ViewTab[]; active: string; className?: string; label?: string }) {
  return (
    <nav aria-label={label} className={cn("-mx-4 mb-6 border-b border-border sm:mx-0", className)}>
      <ul className="edge-fade flex min-w-0 gap-1 overflow-x-auto px-4 scrollbar-thin sm:px-0 sm:[mask-image:none]">
        {items.map((it) => {
          const on = it.key === active;
          const Icon = it.icon;
          return (
            <li key={it.key} className="shrink-0">
              <Link
                href={it.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex h-11 items-center gap-1.5 border-b-2 px-2.5 text-sm font-medium transition-colors duration-150",
                  on ? "border-text text-text" : "border-transparent text-muted hover:text-text",
                )}
              >
                {Icon ? <Icon className={cn("size-4", on ? "text-accent" : "")} aria-hidden /> : null}
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** Secondary switcher: small rounded gray pills (e.g. Active · Completed · All). */
export function ViewPills({ items, active, className, label = "Filter" }: { items: ViewTab[]; active: string; className?: string; label?: string }) {
  return (
    <nav aria-label={label} className={cn("min-w-0", className)}>
      <ul className="flex gap-1 overflow-x-auto scrollbar-thin">
        {items.map((it) => {
          const on = it.key === active;
          const Icon = it.icon;
          return (
            <li key={it.key} className="shrink-0">
              <Link
                href={it.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium transition-colors duration-150 sm:h-9",
                  on ? "bg-surface-2 text-text" : "text-muted hover:bg-hover hover:text-text",
                )}
              >
                {Icon ? <Icon className="size-4" aria-hidden /> : null}
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
