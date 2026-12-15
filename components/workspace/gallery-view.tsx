import * as React from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ChipTone } from "@/lib/chips";
import { IconTile } from "./page-header";

/** Grid of cards with an optional dashed "+ New" card at the end. */
export function GalleryView({
  children,
  newHref,
  newLabel = "New",
  columns = "default",
  className,
  label,
}: {
  children: React.ReactNode;
  newHref?: string;
  newLabel?: string;
  /** "tiles" keeps two per row on phones (machine tiles). */
  columns?: "default" | "tiles";
  className?: string;
  label?: string;
}) {
  return (
    <ul
      aria-label={label}
      className={cn(
        "grid gap-3",
        columns === "tiles" ? "grid-cols-2 sm:grid-cols-3 lg:grid-cols-4" : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3",
        className,
      )}
    >
      {children}
      {newHref ? (
        <li>
          <Link
            href={newHref}
            className="flex h-full min-h-28 items-center justify-center gap-1.5 rounded-lg border border-dashed border-border-strong text-sm text-subtle transition-colors duration-150 hover:bg-hover hover:text-text"
          >
            <Plus className="size-4" aria-hidden /> {newLabel}
          </Link>
        </li>
      ) : null}
    </ul>
  );
}

/** A gallery card: icon tile, title, a few chips, optional meta line. */
export function GalleryCard({
  href,
  icon,
  tone = "gray",
  title,
  subtitle,
  chips,
  meta,
  children,
  className,
}: {
  href?: string;
  icon?: LucideIcon;
  tone?: ChipTone;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  chips?: React.ReactNode;
  meta?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}) {
  const body = (
    <>
      <div className="flex items-start gap-3">
        {icon ? <IconTile icon={icon} tone={tone} size="sm" /> : null}
        <div className="min-w-0">
          <div className="truncate font-medium">{title}</div>
          {subtitle ? <div className="truncate text-sm text-muted">{subtitle}</div> : null}
        </div>
      </div>
      {chips ? <div className="mt-3 flex flex-wrap gap-1">{chips}</div> : null}
      {meta ? <div className="mt-2 text-xs text-muted">{meta}</div> : null}
      {children}
    </>
  );
  const cls = cn("block h-full rounded-lg border border-border bg-canvas p-4 transition-shadow duration-150", href && "hover:shadow-lift", className);
  return <li>{href ? <Link href={href} className={cls}>{body}</Link> : <div className={cls}>{body}</div>}</li>;
}
