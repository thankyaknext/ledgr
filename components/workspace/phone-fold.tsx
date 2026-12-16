"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Folds long secondary content on phones only (< 768 px). On wider screens the
 * content is always shown and the toggle is hidden, so there is no flash.
 */
export function PhoneFold({
  children,
  showLabel,
  hideLabel,
  defaultOpen = false,
  id,
}: {
  children: React.ReactNode;
  showLabel: React.ReactNode;
  hideLabel: React.ReactNode;
  defaultOpen?: boolean;
  id: string;
}) {
  const [open, setOpen] = React.useState(defaultOpen);
  return (
    <div className="ws-fold" data-open={open ? "" : undefined}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className="mb-3 flex min-h-12 w-full items-center justify-between gap-2 rounded-lg border border-border bg-band px-4 text-sm font-medium transition-colors duration-150 hover:bg-hover md:hidden"
      >
        <span>{open ? hideLabel : showLabel}</span>
        <ChevronDown className={cn("size-4 shrink-0 transition-transform duration-150", open && "rotate-180")} aria-hidden />
      </button>
      <div id={id} className="ws-fold-body">{children}</div>
    </div>
  );
}
