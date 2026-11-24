import Link from "next/link";
import { ClipboardCheck, LineChart, ListChecks, Plus } from "lucide-react";
import { requireDepartment } from "@/lib/auth/department";
import { atLeast } from "@/lib/auth/roles";
import { PageHeader } from "@/components/ui/page-header";
import { LinkTabs } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { FormAlert } from "@/components/ui/form-alert";
import { getDepartmentModule } from "@/features/registry";
import { ResultPill } from "@/features/turning/components/inspection-form";

export const metadata = { title: "Inspection" };

export default async function InspectionPage() {
  const ctx = await requireDepartment("turning");
  const mod = getDepartmentModule("turning")!;
  const supervisor = atLeast(ctx.role, "supervisor");
  const [{ data: records }, { data: pendingAck }, { data: partNumbers }] = await Promise.all([
    ctx.supabase
      .from("inspection_records")
      .select("id, type, result, piece_number, inspected_at, approved_at, work_orders:work_orders!inspection_records_organization_id_work_order_id_fkey(number), parts:parts!inspection_records_organization_id_part_id_fkey(part_number), machines:machines!inspection_records_organization_id_machine_id_fkey(name), profiles:profiles!inspection_records_inspected_by_fkey(full_name), inspection_measurements(result, acknowledged_at)")
      .eq("organization_id", ctx.org.id)
      .is("deleted_at", null)
      .order("inspected_at", { ascending: false })
      .limit(60),
    ctx.supabase.from("inspection_measurements").select("id", { count: "exact" }).eq("organization_id", ctx.org.id).eq("result", "fail").is("acknowledged_at", null),
    ctx.supabase.from("inspection_characteristics").select("part_number").eq("organization_id", ctx.org.id).eq("active", true),
  ]);
  const awaitingApproval = (records ?? []).filter((r) => r.type === "first_run" && !r.approved_at);
  const pns = [...new Set((partNumbers ?? []).map((p) => p.part_number))].sort();
  const fmt = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: ctx.settings.timezone });

  return (
    <div>
      <PageHeader
        title="Turning"
        description="First-run and tight-tolerance inspections with automatic pass/fail."
        actions={<Button asChild><Link href="/turning/inspection/new"><Plus /> New inspection</Link></Button>}
      />
      <LinkTabs items={mod.sections} active="inspection" />

      {supervisor && ((pendingAck?.length ?? 0) > 0 || awaitingApproval.length > 0) ? (
        <FormAlert tone="warning" title="Needs a supervisor" className="mb-6">
          {(pendingAck?.length ?? 0) > 0 ? `${pendingAck!.length} out-of-tolerance value${pendingAck!.length === 1 ? "" : "s"} to acknowledge. ` : ""}
          {awaitingApproval.length > 0 ? `${awaitingApproval.length} first run${awaitingApproval.length === 1 ? "" : "s"} waiting for approval.` : ""}
        </FormAlert>
      ) : null}

      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-border p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><ListChecks className="size-4 text-muted" aria-hidden /> Inspection plans</div>
          <div className="flex flex-wrap gap-1.5">
            {pns.map((pn) => <Link key={pn} href={`/turning/inspection/plan?pn=${encodeURIComponent(pn)}`} className="rounded-md border border-border px-2.5 py-1.5 text-sm hover:bg-surface">{pn}</Link>)}
            {supervisor ? <Link href="/turning/inspection/plan" className="rounded-md px-2.5 py-1.5 text-sm font-medium text-accent hover:underline">+ New plan</Link> : null}
          </div>
        </div>
        <div className="rounded-lg border border-border p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><LineChart className="size-4 text-muted" aria-hidden /> Trends</div>
          <div className="flex flex-wrap gap-1.5">
            {pns.map((pn) => <Link key={pn} href={`/turning/inspection/trend?pn=${encodeURIComponent(pn)}`} className="rounded-md border border-border px-2.5 py-1.5 text-sm hover:bg-surface">{pn}</Link>)}
          </div>
        </div>
      </div>

      <h2 className="mb-3 text-sm font-semibold">Recent inspections</h2>
      {!records?.length ? (
        <EmptyState icon={ClipboardCheck} title="No inspections yet" description="Record the first piece off every new setup." action={<Button asChild><Link href="/turning/inspection/new">New inspection</Link></Button>} />
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {records.map((r) => {
            const unacked = r.inspection_measurements.filter((m) => m.result === "fail" && !m.acknowledged_at).length;
            return (
              <li key={r.id}>
                <Link href={`/turning/inspection/${r.id}`} className="flex flex-col gap-1 px-4 py-3 hover:bg-surface sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{r.work_orders?.number} · {r.parts?.part_number}</span>
                      <Badge tone={r.type === "first_run" ? "accent" : "neutral"}>{r.type === "first_run" ? "First run" : "Tight tol."}</Badge>
                      <ResultPill result={r.result} />
                      {r.type === "first_run" ? (r.approved_at ? <Badge tone="success">Approved</Badge> : <Badge tone="warning">Awaiting approval</Badge>) : null}
                      {unacked ? <Badge tone="danger">{unacked} to acknowledge</Badge> : null}
                    </div>
                    <div className="text-sm text-muted">Piece {r.piece_number} · {r.machines?.name ?? "—"} · {r.profiles?.full_name}</div>
                  </div>
                  <span className="text-sm text-muted tabular">{fmt.format(new Date(r.inspected_at))}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
