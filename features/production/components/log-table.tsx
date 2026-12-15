import Link from "next/link";
import { ClipboardList, CalendarClock, FileText, Building2, Disc3, Ruler, UserRound, Hash } from "lucide-react";
import type { SessionContext } from "@/lib/auth/session";
import { atLeast, canEditLog } from "@/lib/auth/roles";
import { EmptyState } from "@/components/ui/empty-state";
import { DataTable, Row, Cell, RowGroup, MoreCell, type Column } from "@/components/workspace/data-table";
import { CalcFooter } from "@/components/workspace/section";
import { Chip, PersonChip } from "@/components/workspace/chip";
import { departmentTone } from "@/lib/chips";
import type { LogRow } from "../queries";
import { stockSummary } from "../format";
import { LogRowActions } from "./log-row-actions";

/**
 * Production log rows, grouped by work order inside a single table (one
 * <tbody> per work order, with a PIECES footer). Becomes row cards on phones.
 */
export function LogTable({ ctx, rows, showStock = false, showDepartment = false, emptyText = "No logs match these filters." }: {
  ctx: SessionContext;
  rows: LogRow[];
  showStock?: boolean;
  showDepartment?: boolean;
  emptyText?: string;
}) {
  if (rows.length === 0) return <EmptyState icon={ClipboardList} title="Nothing logged yet" description={emptyText} />;
  const fmt = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: ctx.settings.timezone });
  const total = rows.reduce((s, r) => s + r.pieces, 0);
  const columns: Column[] = [
    { key: "job", label: "Job", icon: FileText },
    ...(showDepartment ? [{ key: "dept", label: "Dept.", icon: Building2 }] : []),
    { key: "machine", label: "Machine", icon: Disc3 },
    ...(showStock ? [{ key: "stock", label: "Stock", icon: Ruler }] : []),
    { key: "op", label: "Operator", icon: UserRound },
    { key: "when", label: "When", icon: CalendarClock },
    { key: "pieces", label: "Pieces", icon: Hash, className: "text-right" },
    { key: "actions", label: "Actions", srOnly: true, className: "w-0" },
    { key: "more", label: "More", srOnly: true, className: "w-0 p-0" },
  ];
  const groups = new Map<string, LogRow[]>();
  for (const r of rows) {
    const k = r.work_orders?.number ?? "—";
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  return (
    <DataTable
      bodies
      bordered
      caption="Production log"
      minWidth={showStock ? 820 : 680}
      columns={columns}
      footer={<CalcFooter items={[{ label: "Entries", value: rows.length }, { label: "Pieces", value: total }]} />}
    >
      {[...groups.entries()].map(([wo, list]) => (
        <RowGroup
          key={wo}
          title={wo}
          icon={ClipboardList}
          count={list.length}
          colSpan={columns.length}
          footer={groups.size > 1 ? [{ label: "Pieces", value: list.reduce((s, r) => s + r.pieces, 0) }] : undefined}
        >
          {list.map((r) => (
            <Row key={r.id}>
              <Cell primary className="min-w-44">
                <span className="flex flex-wrap items-center gap-1.5">
                  <Link href={`/parts/${r.part_id}`} className="underline decoration-border-strong underline-offset-4 hover:decoration-accent">{r.parts?.part_number}</Link>
                  {r.operation ? <Chip size="sm" tone="teal">{r.operation}</Chip> : null}
                </span>
                <span className="block text-xs font-normal text-muted">{r.parts?.name}{r.notes ? ` · ${r.notes}` : ""}</span>
              </Cell>
              {showDepartment ? <Cell label="Dept."><Chip size="sm" tone={departmentTone(r.department)}><span className="capitalize">{r.department}</span></Chip></Cell> : null}
              <Cell label="Machine">{r.machines?.name ?? "—"}</Cell>
              {showStock ? (
                <Cell label="Stock" className="min-w-44">
                  {r.cut_details ? (
                    <span className="flex flex-col items-end gap-0.5 md:items-start">
                      <Chip size="sm" tone="orange" className="tabular">{stockSummary(r.cut_details)}</Chip>
                      <span className="text-xs text-muted">{[r.cut_details.material_grade, r.cut_details.heat_lot && `Heat ${r.cut_details.heat_lot}`].filter(Boolean).join(" · ")}</span>
                    </span>
                  ) : "—"}
                </Cell>
              ) : null}
              <Cell label="Operator" more className="whitespace-nowrap"><PersonChip name={r.profiles?.full_name} email={r.profiles?.email} /></Cell>
              <Cell label="When" className="whitespace-nowrap tabular text-muted">{fmt.format(new Date(r.logged_at))}</Cell>
              <Cell label="Pieces" className="text-right font-semibold tabular">{r.pieces}</Cell>
              <Cell className="text-right">
                <LogRowActions
                  log={{ id: r.id, pieces: r.pieces, notes: r.notes }}
                  timezone={ctx.settings.timezone}
                  canSeeHistory={atLeast(ctx.role, "supervisor")}
                  canEdit={canEditLog({ role: ctx.role, userId: ctx.userId, ownerId: r.user_id, department: r.department, myDepartments: ctx.myDepartments })}
                />
              </Cell>
              <MoreCell />
            </Row>
          ))}
        </RowGroup>
      ))}
    </DataTable>
  );
}
