import * as React from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Narrow left column (quick actions, page links) plus a wide main column.
 * On phones the left column sits above the main content.
 */
export function TwoColumnPage({ aside, children, className }: { aside: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("grid min-w-0 grid-cols-1 gap-8 lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-10", className)}>
      <aside className="min-w-0 space-y-6">{aside}</aside>
      <div className="min-w-0 space-y-10">{children}</div>
    </div>
  );
}

/** Aside group: heading on a faint band, then content. */
export function AsideSection({ title, children, id }: { title: string; children: React.ReactNode; id?: string }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-2 flex min-h-9 items-center rounded-md bg-band px-3 text-lg font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

/** A list of actions that is a vertical list on desktop and a horizontal scroller on phones. */
export function ActionList({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <ul aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 scrollbar-thin lg:mx-0 lg:flex-col lg:gap-0.5 lg:overflow-visible lg:px-0">
      {children}
    </ul>
  );
}

export function ActionLink({ href, icon: Icon, children, primary, badge }: { href: string; icon?: LucideIcon; children: React.ReactNode; primary?: boolean; badge?: React.ReactNode }) {
  return (
    <li className="shrink-0">
      <Link
        href={href}
        className={cn(
          "flex min-h-11 items-center gap-2 whitespace-nowrap rounded-md px-3 text-sm transition-colors duration-150 lg:min-h-9 lg:px-2.5",
          primary
            ? "border border-border-strong bg-canvas font-medium text-text hover:bg-hover lg:border-border"
            : "border border-border text-muted hover:bg-hover hover:text-text lg:border-transparent",
        )}
      >
        {Icon ? <Icon className={cn("size-4 shrink-0", primary ? "text-accent" : "text-subtle")} aria-hidden /> : null}
        <span className="min-w-0 truncate underline-offset-4 lg:underline lg:decoration-border-strong">{children}</span>
        {badge ? <span className="ml-auto pl-2">{badge}</span> : null}
      </Link>
    </li>
  );
}
