import * as React from "react";
import { cn, initials } from "@/lib/utils";
import type { ChipSpec, ChipTone } from "@/lib/chips";

/* Static class strings so Tailwind can see them. */
const TONE: Record<ChipTone, { chip: string; dot: string; tile: string }> = {
  gray: { chip: "bg-chip-gray-bg text-chip-gray-fg border-chip-gray-bd", dot: "bg-chip-gray-dot", tile: "bg-chip-gray-bg text-chip-gray-fg border-chip-gray-bd" },
  teal: { chip: "bg-chip-teal-bg text-chip-teal-fg border-chip-teal-bd", dot: "bg-chip-teal-dot", tile: "bg-chip-teal-bg text-chip-teal-fg border-chip-teal-bd" },
  green: { chip: "bg-chip-green-bg text-chip-green-fg border-chip-green-bd", dot: "bg-chip-green-dot", tile: "bg-chip-green-bg text-chip-green-fg border-chip-green-bd" },
  blue: { chip: "bg-chip-blue-bg text-chip-blue-fg border-chip-blue-bd", dot: "bg-chip-blue-dot", tile: "bg-chip-blue-bg text-chip-blue-fg border-chip-blue-bd" },
  yellow: { chip: "bg-chip-yellow-bg text-chip-yellow-fg border-chip-yellow-bd", dot: "bg-chip-yellow-dot", tile: "bg-chip-yellow-bg text-chip-yellow-fg border-chip-yellow-bd" },
  orange: { chip: "bg-chip-orange-bg text-chip-orange-fg border-chip-orange-bd", dot: "bg-chip-orange-dot", tile: "bg-chip-orange-bg text-chip-orange-fg border-chip-orange-bd" },
  red: { chip: "bg-chip-red-bg text-chip-red-fg border-chip-red-bd", dot: "bg-chip-red-dot", tile: "bg-chip-red-bg text-chip-red-fg border-chip-red-bd" },
  pink: { chip: "bg-chip-pink-bg text-chip-pink-fg border-chip-pink-bd", dot: "bg-chip-pink-dot", tile: "bg-chip-pink-bg text-chip-pink-fg border-chip-pink-bd" },
  purple: { chip: "bg-chip-purple-bg text-chip-purple-fg border-chip-purple-bd", dot: "bg-chip-purple-dot", tile: "bg-chip-purple-bg text-chip-purple-fg border-chip-purple-bd" },
};

export function toneClasses(tone: ChipTone) {
  return TONE[tone];
}

/** A property chip: soft tint, 1px same-hue border, full-round. */
export function Chip({
  tone = "gray",
  dot,
  size = "md",
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: ChipTone; dot?: boolean; size?: "sm" | "md" }) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full border font-medium [&_svg]:size-3 [&_svg]:shrink-0",
        size === "sm" ? "h-5 px-2 text-xs" : "h-6 px-2.5 text-xs",
        TONE[tone].chip,
        className,
      )}
      {...props}
    >
      {dot ? <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", TONE[tone].dot)} /> : null}
      {children}
    </span>
  );
}

/** Status: always a solid dot plus a label. Pass a spec from lib/chips. */
export function StatusChip({ spec, label, className, size }: { spec: ChipSpec; label?: React.ReactNode; className?: string; size?: "sm" | "md" }) {
  return (
    <Chip tone={spec.tone} dot className={className} size={size}>
      <span className="truncate">{label ?? spec.label}</span>
    </Chip>
  );
}

/** Several tags in a wrapping row. */
export function TagChips({ tags, className }: { tags: { label: string; tone: ChipTone }[]; className?: string }) {
  if (!tags.length) return null;
  return (
    <span className={cn("inline-flex flex-wrap gap-1", className)}>
      {tags.map((t) => (
        <Chip key={t.label} tone={t.tone} size="sm">{t.label}</Chip>
      ))}
    </span>
  );
}

/** Avatar initials plus a name. */
export function PersonChip({ name, email, className, muted }: { name?: string | null; email?: string | null; className?: string; muted?: boolean }) {
  const label = name || email || "Unknown";
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2", className)}>
      <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full border border-chip-teal-bd bg-chip-teal-bg text-[10px] font-semibold text-chip-teal-fg">
        {initials(name ?? "", email ?? "")}
      </span>
      <span className={cn("truncate", muted && "text-muted")}>{label}</span>
    </span>
  );
}

/** Muted count next to a heading or group name. */
export function CountBadge({ children, className, label }: { children: React.ReactNode; className?: string; label?: string }) {
  return (
    <span className={cn("text-sm font-normal text-subtle tabular", className)}>
      {children}
      {label ? <span className="sr-only"> {label}</span> : null}
    </span>
  );
}
