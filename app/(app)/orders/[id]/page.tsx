import Link from "next/link";
import { notFound } from "next/navigation";
import { Package } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { atLeast } from "@/lib/auth/roles";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress";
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
  const [{ data: progress }, logs] = await Promise.all([
    ctx.supabase.from("part_progress").select("*").eq("work_order_id", id),
    listProductionLogs(ctx, null, { workOrderId: id }, 50),
  ]);
  const prog = new Map((progress ?? []).map((p) => [p.part_id!, p]));
  const supervisor = atLeast(ctx.role, "supervisor");
  const totalCut = (progress ?? []).reduce((s, p) => s + (p.pieces_cut ?? 0), 0);
  const totalMachined = (progress ?? []).reduce((s, p) => s + (p.pieces_machined ?? 0), 0);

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
        <Stat label="Pieces machined" value={totalMachined} />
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
              const pr = prog.get(p.id);
              const req = pr?.quantity_required ?? wo.quantity_ordered;
              return (
                <li key={p.id} className="grid gap-3 px-4 py-3 sm:grid-cols-[1fr_160px_160px_auto] sm:items-center">
                  <Link href={`/parts/${p.id}`} className="min-w-0 hover:underline">
                    <div className="font-medium">{p.part_number}{p.revision ? ` rev ${p.revision}` : ""}</div>
                    <div className="truncate text-sm text-muted">{p.name}{p.material ? ` · ${p.material}` : ""}</div>
                  </Link>
                  <div>
                    <div className="mb-1 flex justify-between text-xs text-muted"><span>Cut</span><span className="tabular">{pr?.pieces_cut ?? 0}/{req}</span></div>
                    <ProgressBar value={pr?.pieces_cut ?? 0} max={req} label={`${p.part_number} cut`} />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-xs text-muted"><span>Machined</span><span className="tabular">{pr?.pieces_machined ?? 0}/{req}</span></div>
                    <ProgressBar value={pr?.pieces_machined ?? 0} max={req} label={`${p.part_number} machined`} />
                  </div>
                  {supervisor ? (
                    <PartDialog workOrderId={wo.id} initial={{ id: p.id, work_order_id: wo.id, name: p.name, part_number: p.part_number, revision: p.revision ?? "", material: p.material ?? "", quantity: p.quantity ? String(p.quantity) : "" }} />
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
