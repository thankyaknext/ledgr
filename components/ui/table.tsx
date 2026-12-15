import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Hairline table primitives. Horizontal scroll stays inside TableWrap, never
 * on the page. For grouped tables with footers and phone card-stacks use
 * components/workspace/data-table.tsx, which builds on these.
 */
export function TableWrap({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("relative overflow-x-auto rounded-lg border border-border scrollbar-thin", className)} {...props} />;
}
export function Table({ className, ...props }: React.TableHTMLAttributes<HTMLTableElement>) {
  return <table className={cn("ws-table w-full border-collapse text-sm", className)} {...props} />;
}
export function THead({ className, ...props }: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn("text-left text-[13px] font-normal text-muted", className)} {...props} />;
}
export function TH({ className, ...props }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      scope="col"
      className={cn("whitespace-nowrap border-b border-border px-3 py-1.5 font-normal [&+th]:border-l [&+th]:border-border/60", className)}
      {...props}
    />
  );
}
export function TR({ className, ...props }: React.HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn("border-b border-border transition-colors duration-150 last:border-0 hover:bg-hover", className)} {...props} />;
}
export function TD({ className, ...props }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn("px-3 py-1.5 align-middle [&+td]:border-l [&+td]:border-border/60", className)} {...props} />;
}
