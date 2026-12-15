import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ChipTone } from "@/lib/chips";
import { IconTile } from "@/components/workspace/page-header";

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  tone = "gray",
}: {
  icon?: LucideIcon;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  tone?: ChipTone;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center rounded-lg border border-dashed border-border-strong px-6 py-12 text-center", className)}>
      {icon ? <IconTile icon={icon} tone={tone} className="mb-3" /> : null}
      <h3 className="text-lg font-semibold tracking-tight">{title}</h3>
      {description ? <p className="mt-1 max-w-sm text-sm text-muted">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
