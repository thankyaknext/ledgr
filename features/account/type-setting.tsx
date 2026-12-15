"use client";

import * as React from "react";
import { TYPE_KEY, type TypePref } from "@/lib/theme";
import { cn } from "@/lib/utils";

const OPTIONS: { key: TypePref; label: string; sample: string; hint: string }[] = [
  { key: "standard", label: "Standard", sample: "font-sans", hint: "Clean sans-serif headings (default)." },
  { key: "typewriter", label: "Typewriter", sample: "font-mono", hint: "Monospaced page and section titles. Body text stays the same." },
];

/** Per-device heading font. Stored in localStorage like the theme; no server data. */
export function TypeSetting() {
  const [value, setValue] = React.useState<TypePref>("standard");
  React.useEffect(() => {
    try {
      setValue(localStorage.getItem(TYPE_KEY) === "typewriter" ? "typewriter" : "standard");
    } catch {
      /* storage blocked: keep default */
    }
  }, []);
  const choose = (v: TypePref) => {
    setValue(v);
    const r = document.documentElement;
    if (v === "typewriter") r.setAttribute("data-type", "typewriter");
    else r.removeAttribute("data-type");
    try {
      localStorage.setItem(TYPE_KEY, v);
    } catch {
      /* ignore */
    }
  };
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">Heading font</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {OPTIONS.map((o) => (
          <label
            key={o.key}
            className={cn(
              "flex min-h-11 cursor-pointer flex-col gap-1 rounded-lg border p-3 transition-colors duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent",
              value === o.key ? "border-chip-teal-bd bg-chip-teal-bg" : "border-border hover:bg-hover",
            )}
          >
            <input type="radio" name="type-pref" value={o.key} checked={value === o.key} onChange={() => choose(o.key)} className="sr-only" />
            <span className={cn("text-lg font-bold tracking-tight", o.sample, value === o.key && "text-chip-teal-fg")}>{o.label}</span>
            <span className="text-xs text-muted">{o.hint}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
