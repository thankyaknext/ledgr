import * as React from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ChipTone } from "@/lib/chips";
import { toneClasses } from "./chip";
import { CoverBand } from "./cover-band";

export interface HeaderBullet {
  icon?: LucideIcon;
  /** Underlined lead-in; becomes a link when href is given. */
  label: string;
  href?: string;
  text?: React.ReactNode;
}

/** 44px rounded-square tile with a soft tint and a line icon (the LDGR page icon). */
export function IconTile({ icon: Icon, tone = "teal", size = "lg", className }: { icon: LucideIcon; tone?: ChipTone; size?: "lg" | "sm"; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center border",
        size === "lg" ? "size-11 rounded-[12px] [&_svg]:size-[22px]" : "size-7 rounded-md [&_svg]:size-4",
        toneClasses(tone).tile,
        className,
      )}
    >
      <Icon strokeWidth={1.75} />
    </span>
  );
}

/**
 * Page title block: icon tile, big title, optional description or bullets,
 * a short teal accent bar, and right-aligned actions.
 */
export function PageHeader({
  title,
  description,
  bullets,
  actions,
  icon,
  tone = "teal",
  cover,
  eyebrow,
  className,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  bullets?: HeaderBullet[];
  actions?: React.ReactNode;
  icon?: LucideIcon;
  tone?: ChipTone;
  /** Quiet abstract band above the title (dashboard and department pages only). */
  cover?: boolean;
  eyebrow?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("mb-6", className)}>
      {cover ? <CoverBand /> : null}
      <div className={cn("flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between", cover && "relative z-[1] -mt-7 sm:-mt-8")}>
        <div className="min-w-0">
          {icon ? <IconTile icon={icon} tone={tone} className={cn("mb-3", cover && "shadow-lift ring-4 ring-canvas")} /> : null}
          {eyebrow ? <div className="mb-1 smallcaps text-muted">{eyebrow}</div> : null}
          <h1 className="break-words text-title-sm font-bold tracking-tight sm:text-title">{title}</h1>
          {description ? <p className="mt-2 max-w-2xl text-base text-muted">{description}</p> : null}
          {bullets?.length ? (
            <ul className="mt-2 space-y-1 text-base text-muted">
              {bullets.map((b) => (
                <li key={b.label} className="flex items-start gap-2">
                  <span aria-hidden className="mt-[0.6em] size-1 shrink-0 rounded-full bg-subtle" />
                  <span className="min-w-0">
                    {b.icon ? <b.icon className="mr-1 inline size-4 -translate-y-px text-subtle" aria-hidden /> : null}
                    {b.href ? (
                      <Link href={b.href} className="text-text underline decoration-border-strong underline-offset-4 hover:decoration-accent">{b.label}</Link>
                    ) : (
                      <span className="text-text underline decoration-border-strong underline-offset-4">{b.label}</span>
                    )}
                    {b.text ? <>: {b.text}</> : null}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      <div aria-hidden className="mt-4 h-[3px] w-12 rounded-full bg-accent" />
    </header>
  );
}
