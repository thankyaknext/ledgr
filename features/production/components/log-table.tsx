import Link from "next/link";
import { ClipboardList } from "lucide-react";
import type { SessionContext } from "@/lib/auth/session";
import { atLeast, canEditLog } from "@/lib/auth/roles";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import type { LogRow } from "../queries";
import { stockSummary } from "../format";
import { LogRowActions } from "./log-row-actions";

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
  return (
    <TableWrap>
      <Table>
        <THead>
          <tr>
            <TH>When</TH>
            <TH>Job</TH>
            {showDepartment ? <TH>Dept.</TH> : null}
            <TH>Machine</TH>
            {showStock ? <TH>Stock</TH> : null}
            <TH>Operator</TH>
            <TH className="text-right">Pieces</TH>
            <TH><span className="sr-only">Actions</span></TH>
          </tr>
        </THead>
        <tbody>
          {rows.map((r) => (
            <TR key={r.id}>
              <TD className="whitespace-nowrap tabular text-muted">{fmt.format(new Date(r.logged_at))}</TD>
              <TD className="min-w-40">
                <Link href={`/parts/${r.part_id}`} className="font-medium hover:underline">{r.work_orders?.number} · {r.parts?.part_number}</Link>
                {r.operation ? <span className="ml-1.5 rounded-sm bg-accent-soft px-1.5 py-0.5 text-xs font-medium text-accent">{r.operation}</span> : null}
                <div className="text-xs text-muted">{r.parts?.name}{r.notes ? ` · ${r.notes}` : ""}</div>
              </TD>
              {showDepartment ? <TD className="capitalize">{r.department}</TD> : null}
              <TD>{r.machines?.name ?? "—"}</TD>
              {showStock ? (
                <TD className="min-w-44">
                  {r.cut_details ? (
                    <>
                      <div className="tabular">{stockSummary(r.cut_details)}</div>
                      <div className="text-xs text-muted">{[r.cut_details.material_grade, r.cut_details.heat_lot && `Heat ${r.cut_details.heat_lot}`].filter(Boolean).join(" · ")}</div>
                    </>
                  ) : "—"}
                </TD>
              ) : null}
              <TD className="whitespace-nowrap">{r.profiles?.full_name || r.profiles?.email}</TD>
              <TD className="text-right font-semibold tabular">{r.pieces}</TD>
              <TD className="text-right">
                <LogRowActions
                  log={{ id: r.id, pieces: r.pieces, notes: r.notes }}
                  timezone={ctx.settings.timezone}
                  canSeeHistory={atLeast(ctx.role, "supervisor")}
                  canEdit={canEditLog({ role: ctx.role, userId: ctx.userId, ownerId: r.user_id, department: r.department, myDepartments: ctx.myDepartments })}
                />
              </TD>
            </TR>
          ))}
        </tbody>
        <tfoot>
          <tr className="bg-surface text-sm">
            <TD colSpan={2 + (showDepartment ? 1 : 0) + 1 + (showStock ? 1 : 0) + 1} className="text-muted">{rows.length} {rows.length === 1 ? "entry" : "entries"}</TD>
            <TD className="text-right font-semibold tabular">{total}</TD>
            <TD />
          </tr>
        </tfoot>
      </Table>
    </TableWrap>
  );
}
