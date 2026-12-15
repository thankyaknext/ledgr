import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { Plus } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { CountBadge } from "./chip";

/** Section heading with optional icon, count and a faint warm band behind it. */
export function SectionHeading({
  title,
  icon: Icon,
  count,
  band,
  actions,
  id,
  level = 2,
  className,
}: {
  title: React.ReactNode;
  icon?: LucideIcon;
  count?: React.ReactNode;
  band?: boolean;
  actions?: React.ReactNode;
  id?: string;
  level?: 2 | 3;
  className?: string;
}) {
  const H = level === 2 ? "h2" : "h3";
  return (
    <div className={cn("mb-3 flex min-h-10 items-center justify-between gap-3", band && "rounded-md bg-band px-3", className)}>
      <H id={id} className={cn("flex min-w-0 items-center gap-2 font-semibold tracking-tight", level === 2 ? "text-xl" : "text-lg")}>
        {Icon ? <Icon className="size-5 shrink-0 text-subtle" aria-hidden strokeWidth={1.75} /> : null}
        <span className="truncate">{title}</span>
        {count !== undefined ? <CountBadge>{count}</CountBadge> : null}
      </H>
      {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
    </div>
  );
}

/** Small-caps calculation footer: COMPLETE 78/100 · CHECKED 18/21. */
export function CalcFooter({ items, className }: { items: { label: string; value: React.ReactNode }[]; className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-baseline gap-x-6 gap-y-1 px-3 py-2", className)}>
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-baseline gap-1.5">
          <span className="smallcaps text-subtle">{it.label}</span>
          <span className="text-sm font-medium tabular">{it.value}</span>
        </span>
      ))}
    </div>
  );
}

/** The quiet "+ New" affordance. Muted until hover; 44px tall on touch. */
export function GhostAdd({
  href,
  onClick,
  children = "New",
  className,
  dashed,
}: {
  href?: string;
  onClick?: () => void;
  children?: React.ReactNode;
  className?: string;
  dashed?: boolean;
}) {
  const cls = cn(
    "inline-flex min-h-11 w-full items-center gap-1.5 rounded-md px-2.5 text-sm text-subtle transition-colors duration-150 hover:bg-hover hover:text-text sm:min-h-9",
    dashed && "justify-center border border-dashed border-border-strong",
    className,
  );
  const body = (
    <>
      <Plus className="size-4" aria-hidden /> {children}
    </>
  );
  if (href) return <Link href={href} className={cls}>{body}</Link>;
  return <button type="button" onClick={onClick} className={cls}>{body}</button>;
}

/** Table column header: tiny type icon + muted label. */
export function PropertyHeader({ icon: Icon, children }: { icon?: LucideIcon; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {Icon ? <Icon className="size-3.5 shrink-0 text-subtle" aria-hidden strokeWidth={1.75} /> : null}
      {children}
    </span>
  );
}

/**
 * Keeps a page's main action (Log, Sign, Clock) in thumb reach on phones:
 * sticks just above the bottom tab bar; sits inline on desktop.
 */
export function StickyActionBar({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      data-sticky-bar=""
      className={cn(
        "sticky bottom-[calc(var(--sl-tabbar-h)+env(safe-area-inset-bottom))] z-10 -mx-4 border-t border-border bg-canvas/95 px-4 py-3 backdrop-blur lg:static lg:mx-0 lg:border-0 lg:bg-transparent lg:px-0 lg:py-0 lg:backdrop-blur-none",
        className,
      )}
    >
      {children}
    </div>
  );
}
