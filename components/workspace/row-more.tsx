"use client";
import * as React from "react";
import { ChevronDown } from "lucide-react";

/** Phone-only: expands the hidden (data-more) cells of its row card. */
export function RowMoreButton() {
  const [open, setOpen] = React.useState(false);
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={(e) => {
        const tr = (e.currentTarget as HTMLElement).closest("tr");
        const next = !open;
        if (tr) {
          if (next) tr.setAttribute("data-open", "");
          else tr.removeAttribute("data-open");
        }
        setOpen(next);
      }}
      className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-muted hover:text-text"
    >
      {open ? "Less" : "More"}
      <ChevronDown className={`size-4 transition-transform duration-150 ${open ? "rotate-180" : ""}`} aria-hidden />
    </button>
  );
}
