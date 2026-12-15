import * as React from "react";
import { cn } from "@/lib/utils";

export function Stat({ label, value, hint, className }: { label: string; value: React.ReactNode; hint?: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-lg border border-border bg-canvas px-4 py-3 transition-shadow duration-150", className)}>
      <div className="smallcaps text-subtle">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular">{value}</div>
      {hint ? <div className="mt-0.5 text-xs text-muted">{hint}</div> : null}
    </div>
  );
}
