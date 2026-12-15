import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { CountBadge } from "./chip";
import { CalcFooter, PropertyHeader } from "./section";
import { RowMoreButton } from "./row-more";

export interface Column {
  key: string;
  label: React.ReactNode;
  icon?: LucideIcon;
  className?: string;
  /** Visually hidden header (e.g. an actions column). */
  srOnly?: boolean;
}

/**
 * Hairline table. Below 768px (when `stack` is on) each row becomes a card:
 * the `primary` cell is the title, other cells show their data-label, and
 * cells marked `more` hide behind a "More" toggle. One DOM for both forms.
 */
export function DataTable({
  columns,
  children,
  footer,
  stack = true,
  bordered = false,
  caption,
  className,
  minWidth,
  bodies = false,
}: {
  columns: Column[];
  children: React.ReactNode;
  footer?: React.ReactNode;
  stack?: boolean;
  bordered?: boolean;
  caption?: string;
  className?: string;
  /** Desktop min width before the table scrolls inside its container. */
  minWidth?: number;
  /** Children are <RowGroup> bodies (groups inside one table) instead of rows. */
  bodies?: boolean;
}) {
  return (
    <div
      // Wide tables scroll sideways inside this box; make it reachable by keyboard.
      {...(minWidth ? { role: "region", "aria-label": caption ?? "Table", tabIndex: 0 } : {})}
      className={cn("relative min-w-0 overflow-x-auto scrollbar-thin focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent", bordered && (stack ? "md:rounded-lg md:border md:border-border" : "rounded-lg border border-border"), !bordered && "md:border-b md:border-border", className)}>
      <table className="ws-table w-full border-collapse text-sm" data-stack={stack ? "" : undefined} style={minWidth ? { minWidth } : undefined}>
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead className="text-left text-[13px] text-muted">
          <tr>
            {columns.map((c) => (
              <th
                key={c.key}
                scope="col"
                className={cn("whitespace-nowrap border-b border-border px-3 py-1.5 font-normal [&+th]:border-l [&+th]:border-border/60", c.className)}
              >
                {c.srOnly ? <span className="sr-only">{c.label}</span> : <PropertyHeader icon={c.icon}>{c.label}</PropertyHeader>}
              </th>
            ))}
          </tr>
        </thead>
        {bodies ? children : <tbody>{children}</tbody>}
        {footer ? (
          <tfoot>
            <tr>
              <td colSpan={columns.length} className="p-0">{footer}</td>
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}

/** A table row. `href` makes the whole primary cell a link target via the cell itself. */
export function Row({ children, className, ...props }: React.HTMLAttributes<HTMLTableRowElement>) {
  return (
    <tr className={cn("border-b border-border transition-colors duration-150 last:border-0 hover:bg-hover", className)} {...props}>
      {children}
    </tr>
  );
}

/** A cell. `label` feeds the phone card form; `primary` is the row title; `more` hides it behind More on phones. */
export function Cell({
  label,
  primary,
  more,
  className,
  children,
  ...props
}: React.TdHTMLAttributes<HTMLTableCellElement> & { label?: string; primary?: boolean; more?: boolean }) {
  return (
    <td
      data-label={primary ? undefined : label}
      data-primary={primary ? "" : undefined}
      data-more={more ? "" : undefined}
      className={cn("px-3 py-1.5 align-middle [&+td]:border-l [&+td]:border-border/60", primary && "font-medium", className)}
      {...props}
    >
      {children}
    </td>
  );
}

/** Last cell of a row that has `more` cells: a "More" toggle visible only in the phone card form. */
export function MoreCell() {
  return (
    <td className="ws-only-stack justify-end p-0">
      <RowMoreButton />
    </td>
  );
}

/**
 * A collapsible group (toggle, icon, name, count) with an optional small-caps
 * calc footer under its table. Uses <details>, so it works without JS.
 */
export function TableGroup({
  title,
  icon: Icon,
  count,
  footer,
  defaultOpen = true,
  actions,
  children,
  className,
}: {
  title: React.ReactNode;
  icon?: LucideIcon;
  count?: React.ReactNode;
  footer?: { label: string; value: React.ReactNode }[];
  defaultOpen?: boolean;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("relative mb-6", className)}>
    {actions ? <div className="absolute right-0 top-0 z-[1] flex min-h-11 items-center gap-1 sm:min-h-9">{actions}</div> : null}
    <details open={defaultOpen} className="group/tg">
      <summary className={cn("flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-md px-1 hover:bg-hover sm:min-h-9 [&::-webkit-details-marker]:hidden", actions && "pr-40")}>
        <ChevronRight className="size-4 shrink-0 text-muted transition-transform duration-150 group-open/tg:rotate-90" aria-hidden />
        {Icon ? <Icon className="size-4 shrink-0 text-subtle" aria-hidden strokeWidth={1.75} /> : null}
        <span className="min-w-0 truncate font-medium underline decoration-border-strong underline-offset-4">{title}</span>
        {count !== undefined ? <CountBadge>{count}</CountBadge> : null}
      </summary>
      <div className="mt-1">
        {children}
        {footer?.length ? <CalcFooter items={footer} className="md:pl-[30%]" /> : null}
      </div>
    </details>
    </div>
  );
}

/**
 * A group inside one table (one <tbody>): header row with icon, name and count,
 * the rows, and an optional calc footer row. Use with <DataTable bodies>.
 */
export function RowGroup({
  title,
  icon: Icon,
  count,
  colSpan,
  footer,
  children,
}: {
  title: React.ReactNode;
  icon?: LucideIcon;
  count?: React.ReactNode;
  colSpan: number;
  footer?: { label: string; value: React.ReactNode }[];
  children: React.ReactNode;
}) {
  return (
    <tbody className="ws-group">
      <tr className="ws-group-head">
        <th scope="rowgroup" colSpan={colSpan} className="px-1 pb-1 pt-4 text-left text-sm font-medium">
          <span className="flex flex-wrap items-center gap-2">
            {Icon ? <Icon className="size-4 text-subtle" aria-hidden strokeWidth={1.75} /> : null}
            {typeof title === "string" ? <span className="underline decoration-border-strong underline-offset-4">{title}</span> : title}
            {count !== undefined ? <CountBadge>{count}</CountBadge> : null}
          </span>
        </th>
      </tr>
      {children}
      {footer?.length ? (
        <tr className="ws-group-foot">
          <td colSpan={colSpan} className="p-0">
            <CalcFooter items={footer} />
          </td>
        </tr>
      ) : null}
    </tbody>
  );
}
