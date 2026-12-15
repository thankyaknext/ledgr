import Link from "next/link";
import { notFound } from "next/navigation";
import { requireDepartment } from "@/lib/auth/department";
import { canEditLog } from "@/lib/auth/roles";
import { PageHeader } from "@/components/ui/page-header";
import { Stat } from "@/components/ui/stat";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import { recentJobs } from "@/features/production/queries";
import { CHANGE_REASON_LABEL, TOOL_OP_LABEL } from "@/features/turning/schema";
import { ChangeInsertDialog } from "@/features/turning/components/change-insert-dialog";
import { LifeBadge, LifeBar } from "@/features/turning/components/tool-life";
import { OverrideButton } from "@/features/turning/components/override-button";
import { formatLength } from "@/lib/units";
import { RefreshCw, Hammer } from "lucide-react";

export default async function ToolDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireDepartment("turning");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ data: tool }, { data: stats }, { data: changes }, recent] = await Promise.all([
    ctx.supabase.from("tools").select("*, machines:machines!tools_organization_id_machine_id_fkey(name)").eq("id", id).maybeSingle(),
    ctx.supabase.from("tool_life_stats").select("*").eq("tool_id", id).maybeSingle(),
    ctx.supabase.from("insert_change_stats").select("*").eq("tool_id", id).order("changed_at", { ascending: false }),
    recentJobs(ctx, "turning"),
  ]);
  if (!tool) notFound();
  const list = changes ?? [];
  const changedBy = [...new Set(list.map((c) => c.changed_by).filter((x): x is string => Boolean(x)))];
  const woIds = [...new Set(list.map((c) => c.work_order_id).filter((x): x is string => Boolean(x)))];
  const [{ data: people }, { data: wos }] = await Promise.all([
    changedBy.length ? ctx.supabase.from("profiles").select("id, full_name").in("id", changedBy) : Promise.resolve({ data: [] as { id: string; full_name: string }[] }),
    woIds.length ? ctx.supabase.from("work_orders").select("id, number").in("id", woIds) : Promise.resolve({ data: [] as { id: string; number: string }[] }),
  ]);
  const who = new Map((people ?? []).map((p) => [p.id, p.full_name]));
  const woNum = new Map((wos ?? []).map((w) => [w.id, w.number]));
  const current = list.find((c) => c.is_current) ?? null;
  const fmt = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: ctx.settings.timezone });
  const machineName = tool.machines?.name ?? "Any machine";

  return (
    <div>
      <PageHeader icon={Hammer} tone="teal"
        eyebrow={<Link href="/turning/tools" className="hover:underline">Tools & inserts</Link>}
        title={`${tool.station} · ${tool.description}`}
        description={`${machineName} · ${TOOL_OP_LABEL[tool.operation]}${tool.holder ? ` · ${tool.holder}` : ""}`}
        actions={
          <ChangeInsertDialog
            recent={recent}
            defaultJob={recent[0] ?? null}
            tool={{ id: tool.id, station: tool.station, description: tool.description, defaultInsert: tool.default_insert, edgesPerInsert: tool.edges_per_insert, machineName }}
            current={current ? { designation: current.insert_designation!, grade: current.grade, noseRadius: current.nose_radius, edgeNumber: current.edge_number!, edgesTotal: current.edges_total!, piecesRun: current.pieces_run ?? 0 } : null}
          />
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Avg pieces / edge" value={stats?.avg_pieces_per_edge ?? "—"} />
        <Stat label="Avg pieces / insert" value={stats?.avg_pieces_per_insert ?? "—"} />
        <Stat label="Expected life" value={tool.expected_life_pieces ? `${tool.expected_life_pieces} pcs` : "—"} hint="Per edge" />
        <Stat label="Changes recorded" value={stats?.change_count ?? 0} />
      </div>
      <div className="mb-8 rounded-lg border border-border p-4">
        <div className="mb-2 flex items-center justify-between"><span className="text-sm font-semibold">Current edge</span><LifeBadge status={stats?.life_status ?? null} /></div>
        <LifeBar current={current?.pieces_run ?? 0} expected={tool.expected_life_pieces} />
      </div>
      <h2 className="mb-3 text-sm font-semibold">Change history</h2>
      {list.length === 0 ? (
        <EmptyState icon={RefreshCw} title="No changes yet" description="Each insert change or index is listed here with the pieces it ran." />
      ) : (
        <TableWrap>
          <Table>
            <THead>
              <tr><TH>Installed</TH><TH>Insert</TH><TH>Edge</TH><TH>Reason</TH><TH>Job</TH><TH>By</TH><TH className="text-right">Pieces run</TH><TH /></tr>
            </THead>
            <tbody>
              {list.map((c) => (
                <TR key={c.id}>
                  <TD className="whitespace-nowrap tabular">{fmt.format(new Date(c.changed_at!))}</TD>
                  <TD>
                    <div className="font-medium">{c.insert_designation}</div>
                    <div className="text-xs text-muted">{[c.grade, c.nose_radius !== null ? `r ${formatLength(c.nose_radius, "in")}` : null].filter(Boolean).join(" · ")}</div>
                  </TD>
                  <TD className="whitespace-nowrap">{c.kind === "new_insert" ? <Badge tone="accent">New</Badge> : null} {c.edge_number}/{c.edges_total}</TD>
                  <TD>{CHANGE_REASON_LABEL[c.reason!]}</TD>
                  <TD>{c.work_order_id ? woNum.get(c.work_order_id) : "—"}</TD>
                  <TD className="whitespace-nowrap">{c.changed_by ? who.get(c.changed_by) : "—"}</TD>
                  <TD className="text-right tabular">
                    <span className="font-semibold">{c.pieces_run}</span>
                    {c.is_current ? <span className="ml-1 text-xs text-muted">(running)</span> : null}
                    {c.pieces_override !== null ? <span className="ml-1 text-xs text-muted">(manual)</span> : null}
                  </TD>
                  <TD className="text-right">
                    {canEditLog({ role: ctx.role, userId: ctx.userId, ownerId: c.changed_by!, department: "turning", myDepartments: ctx.myDepartments }) ? (
                      <OverrideButton id={c.id!} computed={c.pieces_computed ?? 0} override={c.pieces_override} />
                    ) : null}
                  </TD>
                </TR>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      )}
    </div>
  );
}
