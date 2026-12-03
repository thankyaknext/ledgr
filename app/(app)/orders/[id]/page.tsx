import Link from "next/link";
import { notFound } from "next/navigation";
import { Package } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { atLeast } from "@/lib/auth/roles";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { partStages } from "@/features/work-orders/progress";
import { StageBars } from "@/features/work-orders/components/stage-bars";
import { Stat } from "@/components/ui/stat";
import { PartDialog, WorkOrderDialog } from "@/features/work-orders/components/forms";
import { WorkOrderStatusBadge } from "@/features/work-orders/components/status-badge";
import { listProductionLogs } from "@/features/production/queries";
import { LogTable } from "@/features/production/components/log-table";

export default async function WorkOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireSession();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: wo } = await ctx.supabase.from("work_orders").select("*, parts(*)").eq("id", id).eq("organization_id", ctx.org.id).maybeSingle();
  if (!wo) notFound();
  const [stagesBy, logs] = await Promise.all([partStages(ctx, { workOrderIds: [id] }), listProductionLogs(ctx, null, { workOrderId: id }, 50)]);
  const supervisor = atLeast(ctx.role, "supervisor");
  const all = [...stagesBy.values()];
  const totalCut = all.reduce((s, p) => s + (p.stages[0]?.done ?? 0), 0);
  const totalFinished = all.reduce((s, p) => s + Math.min(p.required, p.finished), 0);

  return (
    <div>
      <PageHeader
        eyebrow={<Link href="/orders" className="hover:underline">Work orders</Link>}
        title={<span className="flex items-center gap-2">{wo.number} <WorkOrderStatusBadge status={wo.status} /></span>}
        description={[wo.customer, wo.due_date ? `Due ${wo.due_date}` : null].filter(Boolean).join(" · ")}
        actions={
          supervisor ? (
            <WorkOrderDialog
              trigger="edit"
              initial={{ id: wo.id, number: wo.number, customer: wo.customer ?? "", due_date: wo.due_date ?? "", status: wo.status, quantity_ordered: String(wo.quantity_ordered), notes: wo.notes ?? "" }}
            />
          ) : null
        }
      />
      <div className="mb-6 grid grid-cols-3 gap-3">
        <Stat label="Ordered" value={wo.quantity_ordered} />
        <Stat label="Pieces cut" value={totalCut} />
        <Stat label="Finished (last op)" value={totalFinished} />
      </div>
      {wo.notes ? <p className="mb-6 rounded-md bg-surface px-3 py-2.5 text-sm">{wo.notes}</p> : null}

      <section className="mb-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Parts</h2>
          {supervisor ? <PartDialog workOrderId={wo.id} /> : null}
        </div>
        {wo.parts.length === 0 ? (
          <EmptyState icon={Package} title="No parts yet" description="Add the parts this work order makes." action={supervisor ? <PartDialog workOrderId={wo.id} /> : undefined} />
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {wo.parts.map((p) => {
              const st = stagesBy.get(p.id);
              const req = st?.required ?? wo.quantity_ordered;
              return (
                <li key={p.id} className="grid gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] sm:items-center">
                  <Link href={`/parts/${p.id}`} className="min-w-0 hover:underline">
                    <div className="font-medium">{p.part_number}{p.revision ? ` rev ${p.revision}` : ""}</div>
                    <div className="truncate text-sm text-muted">{p.name}{p.material ? ` · ${p.material}` : ""}</div>
                  </Link>
                  <StageBars stages={st?.stages ?? []} required={req} label={p.part_number} />
                  {supervisor ? (
                    <PartDialog workOrderId={wo.id} initial={{ id: p.id, work_order_id: wo.id, name: p.name, part_number: p.part_number, revision: p.revision ?? "", material: p.material ?? "", quantity: p.quantity ? String(p.quantity) : "", operations: p.operations.join(", ") }} />
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">Recent production</h2>
          <a className="text-sm font-medium text-accent hover:underline" href={`/api/export/production?wo=${wo.id}`}>Export CSV</a>
        </div>
        <LogTable ctx={ctx} rows={logs} showDepartment showStock emptyText="Logs for this work order appear here." />
      </section>
    </div>
  );
}
