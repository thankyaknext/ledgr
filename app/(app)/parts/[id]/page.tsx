import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/page-header";
import { Stat } from "@/components/ui/stat";
import { Badge } from "@/components/ui/badge";
import { ProgressBar } from "@/components/ui/progress";
import { partStages } from "@/features/work-orders/progress";
import { listProductionLogs } from "@/features/production/queries";
import { LogTable } from "@/features/production/components/log-table";
import { ResultPill } from "@/features/turning/components/inspection-form";
import { SHIM_LOCATION_LABEL } from "@/features/turning/schema";

export default async function PartPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireSession();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: part } = await ctx.supabase.from("parts").select("*, work_orders!inner(id, number, customer, quantity_ordered, status, due_date)").eq("id", id).eq("organization_id", ctx.org.id).maybeSingle();
  if (!part) notFound();
  const turning = ctx.departments.some((d) => d.key === "turning");
  const [{ data: byDept }, sawLogs, otherLogs, { data: setups }, { data: inspections }, { data: shims }] = await Promise.all([
    ctx.supabase.from("production_by_department").select("department, pieces").eq("part_id", id),
    listProductionLogs(ctx, "saw", { partId: id }, 50),
    listProductionLogs(ctx, null, { partId: id }, 100).then((r) => r.filter((l) => l.department !== "saw").slice(0, 30)),
    turning
      ? ctx.supabase
          .from("setups")
          .select("id, operation, version, status, setup_date, cloned_from_id, machines:machines!setups_organization_id_machine_id_fkey(name), work_orders:work_orders!setups_organization_id_work_order_id_fkey(number), profiles:profiles!setups_set_up_by_fkey(full_name)")
          .eq("organization_id", ctx.org.id)
          .eq("part_number", part.part_number)
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .limit(20)
      : Promise.resolve({ data: [] as never[] }),
    ctx.supabase.from("inspection_records").select("id, type, result, piece_number, inspected_at, approved_at").eq("part_id", id).is("deleted_at", null).order("inspected_at", { ascending: false }).limit(20),
    ctx.supabase.from("shim_logs").select("id, location, total_thickness, recorded_at, tools:tools!shim_logs_organization_id_tool_id_fkey(station, description)").eq("part_id", id).is("deleted_at", null).order("recorded_at", { ascending: false }).limit(10),
  ]);
  const required = part.quantity ?? part.work_orders.quantity_ordered;
  const dept = new Map((byDept ?? []).map((d) => [d.department!, d.pieces ?? 0]));
  const fmt = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: ctx.settings.timezone });
  const deptList = ctx.departments.filter((d) => d.key !== "maintenance");
  const stageInfo = part.operations.length ? (await partStages(ctx, { partIds: [id] })).get(id) : undefined;
  const counters = stageInfo
    ? stageInfo.stages.map((st) => ({ key: st.label, name: st.label === "Saw" ? "Saw (cut)" : st.label, n: st.done }))
    : deptList.map((d) => ({ key: d.key, name: d.name, n: dept.get(d.key) ?? 0 }));

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow={<Link href={`/orders/${part.work_orders.id}`} className="hover:underline">{part.work_orders.number}</Link>}
        title={`${part.part_number}${part.revision ? ` rev ${part.revision}` : ""}`}
        description={`${part.name}${part.material ? ` · ${part.material}` : ""}${part.work_orders.customer ? ` · ${part.work_orders.customer}` : ""}`}
      />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Required" value={required} />
        {counters.map((d) => {
          const n = d.n;
          return (
            <div key={d.key} className="rounded-lg border border-border px-4 py-3">
              <div className="text-xs font-medium text-muted">{d.name}</div>
              <div className="mt-1 text-xl font-semibold tabular">{n}<span className="text-sm font-normal text-muted"> / {required}</span></div>
              <ProgressBar value={n} max={required} label={`${d.name} progress`} className="mt-2" />
            </div>
          );
        })}
      </div>

      <section>
        <h2 className="mb-3 text-sm font-semibold">Saw history</h2>
        <LogTable ctx={ctx} rows={sawLogs} showStock emptyText="No raw stock cut for this part yet." />
      </section>

      <section>
        <h2 className="mb-3 text-sm font-semibold">Machining logs</h2>
        <LogTable ctx={ctx} rows={otherLogs} showDepartment emptyText="No machining logged for this part yet." />
      </section>

      {turning ? (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Setup history for {part.part_number}</h2>
            <Link href="/turning/setups/new" className="text-sm font-medium text-accent hover:underline">Start setup</Link>
          </div>
          {!setups?.length ? <p className="text-sm text-muted">No setups recorded for this part number.</p> : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {setups.map((s) => (
                <li key={s.id}>
                  <Link href={`/turning/setups/${s.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm hover:bg-surface">
                    <span className="flex items-center gap-2">
                      <span className="font-medium">{s.operation} v{s.version}</span>
                      {s.status === "draft" ? <Badge tone="warning">Draft</Badge> : <Badge tone="success">Final</Badge>}
                      {s.cloned_from_id ? <Badge tone="outline">Reused</Badge> : null}
                    </span>
                    <span className="text-muted">{s.work_orders?.number} · {s.machines?.name ?? "—"} · {s.profiles?.full_name} · {s.setup_date}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Inspections</h2>
          <Link href={`/turning/inspection/trend?pn=${encodeURIComponent(part.part_number)}`} className="text-sm font-medium text-accent hover:underline">Trends</Link>
        </div>
        {!inspections?.length ? <p className="text-sm text-muted">No inspections for this part.</p> : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {inspections.map((r) => (
              <li key={r.id}>
                <Link href={`/turning/inspection/${r.id}`} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm hover:bg-surface">
                  <span className="flex items-center gap-2">
                    <span className="font-medium">{r.type === "first_run" ? "First run" : "Tight tolerance"} · piece {r.piece_number}</span>
                    <ResultPill result={r.result} />
                    {r.type === "first_run" ? (r.approved_at ? <Badge tone="success">Approved</Badge> : <Badge tone="warning">Awaiting approval</Badge>) : null}
                  </span>
                  <span className="text-muted tabular">{fmt.format(new Date(r.inspected_at))}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {shims?.length ? (
        <section>
          <h2 className="mb-3 text-sm font-semibold">Shims used</h2>
          <ul className="divide-y divide-border rounded-lg border border-border text-sm">
            {shims.map((s) => (
              <li key={s.id} className="flex justify-between gap-2 px-4 py-2.5">
                <span>{s.tools ? `${s.tools.station} ${s.tools.description} · ` : ""}{SHIM_LOCATION_LABEL[s.location]}</span>
                <span className="tabular"><strong>{Number(s.total_thickness).toFixed(4)} in</strong> <span className="text-muted">· {fmt.format(new Date(s.recorded_at))}</span></span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
