import * as React from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ChipTone } from "@/lib/chips";
import { Chip, CountBadge } from "./chip";
import { GhostAdd } from "./section";

export interface BoardColumn {
  key: string;
  title: string;
  tone?: ChipTone;
  cards: React.ReactNode[];
  addHref?: string;
  addLabel?: string;
}

/**
 * Columns with a tinted header chip and a count. Scrolls sideways inside its
 * own container with snap points (never the page). Empty columns can be tucked
 * into a "Hidden columns" list. No drag: changes go through existing controls.
 */
export function BoardView({ columns, hideEmpty = false, label, className }: { columns: BoardColumn[]; hideEmpty?: boolean; label: string; className?: string }) {
  const shown = hideEmpty ? columns.filter((c) => c.cards.length > 0) : columns;
  const hidden = hideEmpty ? columns.filter((c) => c.cards.length === 0) : [];
  return (
    <div className={cn("-mx-4 overflow-x-auto px-4 pb-2 scrollbar-thin sm:mx-0 sm:px-0", className)} role="region" aria-label={label} tabIndex={0}>
      <div className="flex snap-x snap-mandatory gap-4 sm:snap-none">
        {shown.map((col) => (
          <section key={col.key} aria-label={`${col.title}, ${col.cards.length}`} className="w-[78vw] max-w-72 shrink-0 snap-start sm:w-72">
            <div className="sticky top-0 mb-2 flex min-h-9 items-center gap-2">
              {col.tone ? <Chip tone={col.tone} size="sm">{col.title}</Chip> : <span className="text-sm font-medium">{col.title}</span>}
              <CountBadge>{col.cards.length}</CountBadge>
            </div>
            <ul className="space-y-2">
              {col.cards.map((card, i) => (
                <li key={i}>{card}</li>
              ))}
            </ul>
            {col.addHref ? <GhostAdd href={col.addHref} className="mt-1">{col.addLabel ?? "New"}</GhostAdd> : null}
          </section>
        ))}
        {hidden.length ? (
          <aside className="w-48 shrink-0 pt-1">
            <div className="mb-2 flex min-h-9 items-center gap-1.5 text-sm text-subtle"><EyeOff className="size-3.5" aria-hidden /> Hidden columns</div>
            <ul className="space-y-1 text-sm text-muted">
              {hidden.map((c) => (
                <li key={c.key} className="flex items-center justify-between gap-2 rounded-md px-2 py-1">
                  <span>{c.title}</span>
                  <CountBadge>0</CountBadge>
                </li>
              ))}
            </ul>
          </aside>
        ) : null}
      </div>
    </div>
  );
}

/** White card with a 1px border, soft radius; lifts gently on hover. */
export function BoardCard({
  href,
  title,
  icon: Icon,
  chips,
  meta,
  children,
  className,
}: {
  href?: string;
  title: React.ReactNode;
  icon?: LucideIcon;
  chips?: React.ReactNode;
  meta?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  const body = (
    <>
      <div className="flex items-start gap-2 font-medium leading-snug">
        {Icon ? <Icon className="mt-0.5 size-4 shrink-0 text-subtle" aria-hidden /> : null}
        <span className="min-w-0 break-words">{title}</span>
      </div>
      {chips ? <div className="mt-2 flex flex-wrap gap-1">{chips}</div> : null}
      {meta ? <div className="mt-2 text-xs text-muted">{meta}</div> : null}
      {children}
    </>
  );
  const cls = cn("block rounded-lg border border-border bg-canvas p-3 transition-shadow duration-150", href && "hover:shadow-lift focus-visible:shadow-lift", className);
  return href ? <Link href={href} className={cls}>{body}</Link> : <div className={cls}>{body}</div>;
}
