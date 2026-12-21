import Link from "next/link";
import { notFound } from "next/navigation";
import { Package, ClipboardList, Factory, Route, QrCode, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requireSession } from "@/lib/auth/session";
import { atLeast } from "@/lib/auth/roles";
import { PageHeader } from "@/components/workspace/page-header";
import { SectionHeading, CalcFooter } from "@/components/workspace/section";
import { EmptyState } from "@/components/ui/empty-state";
import { partStages } from "@/features/work-orders/progress";
import { StageBars } from "@/features/work-orders/components/stage-bars";
import { Stat } from "@/components/ui/stat";
import { PartDialog, WorkOrderDialog } from "@/features/work-orders/components/forms";
import { WorkOrderStatusBadge } from "@/features/work-orders/components/status-badge";
import { listProductionLogs } from "@/features/production/queries";
import { LogTable } from "@/features/production/components/log-table";
import type { FieldKey } from "@/features/work-orders/drawing-text";
import { listSheets } from "@/features/traveler/sheets";
import { WorkOrderSheets } from "@/features/traveler/components/work-order-sheets";

export default async function WorkOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireSession();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: wo } = await ctx.supabase.from("work_orders").select("*, parts(*)").eq("id", id).eq("organization_id", ctx.org.id).maybeSingle();
  if (!wo) notFound();
  const [stagesBy, logs, { data: traveler }] = await Promise.all([
    partStages(ctx, { workOrderIds: [id] }),
    listProductionLogs(ctx, null, { workOrderId: id }, 50),
    ctx.supabase.from("travelers").select("short_id").eq("organization_id", ctx.org.id).eq("work_order_id", id).maybeSingle(),
  ]);
  const travelerHref = ctx.settings.traveler_enabled && traveler ? `/t/${traveler.short_id}` : null;
  const supervisor = atLeast(ctx.role, "supervisor");
  const sheets = travelerHref && supervisor ? await listSheets(ctx, id) : null;
  // Header fields a drawing upload may fill in (part fields only when there's one part to fill).
  const only = wo.parts.length === 1 ? wo.parts[0]! : null;
  const blanks: FieldKey[] = [
    ...(["customer", "po_number"] as const).filter((k) => !wo[k]),
    ...(only ? (["revision", "material", "material_size"] as const).filter((k) => !only[k]) : []),
  ];
  const all = [...stagesBy.values()];
  const totalCut = all.reduce((s, p) => s + (p.stages[0]?.done ?? 0), 0);
  const totalFinished = all.reduce((s, p) => s + Math.min(p.required, p.finished), 0);

  return (
    <div>
      <PageHeader
        icon={ClipboardList}
        tone="blue"
        eyebrow={<Link href="/orders" className="hover:underline">Work orders</Link>}
        title={<span className="flex flex-wrap items-center gap-3">{wo.number} <WorkOrderStatusBadge status={wo.status} /></span>}
        description={[wo.customer, wo.po_number ? `PO# ${wo.po_number}` : null, wo.due_date ? `Due ${wo.due_date}` : null].filter(Boolean).join(" · ")}
        actions={
          <div className="flex flex-wrap gap-2">
            {travelerHref ? <Button asChild><Link href={travelerHref}><Route /> Traveler</Link></Button> : null}
            {travelerHref && supervisor ? <Button asChild variant="secondary"><Link href={`${travelerHref}/print`}><QrCode /> Print / QR</Link></Button> : null}
            {supervisor ? (
            <WorkOrderDialog
              trigger="edit"
              initial={{ id: wo.id, number: wo.number, customer: wo.customer ?? "", po_number: wo.po_number ?? "", due_date: wo.due_date ?? "", status: wo.status, quantity_ordered: String(wo.quantity_ordered), notes: wo.notes ?? "", requires_saw: wo.requires_saw, requires_milling: wo.requires_milling }}
            />
            ) : null}
          </div>
        }
      />
      <div className="mb-6 grid grid-cols-3 gap-3">
        <Stat label="Ordered" value={wo.quantity_ordered} />
        <Stat label="Pieces cut" value={totalCut} />
        <Stat label="Finished (last op)" value={totalFinished} />
      </div>
      {wo.notes ? <blockquote className="mb-8 border-l-[3px] border-accent bg-band/50 py-2.5 pl-4 pr-3 text-sm">{wo.notes}</blockquote> : null}

      <section className="mb-10">
        <SectionHeading title="Parts" icon={Package} count={wo.parts.length} actions={supervisor ? <PartDialog workOrderId={wo.id} /> : null} />
        {wo.parts.length === 0 ? (
          <EmptyState icon={Package} title="No parts yet" description="Add the parts this work order makes." action={supervisor ? <PartDialog workOrderId={wo.id} /> : undefined} />
        ) : (
          <>
          <ul className="divide-y divide-border border-y border-border">
            {wo.parts.map((p) => {
              const st = stagesBy.get(p.id);
              const req = st?.required ?? wo.quantity_ordered;
              return (
                <li key={p.id} className="grid gap-3 px-1 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] sm:items-center">
                  <Link href={`/parts/${p.id}`} className="group min-w-0">
                    <div className="font-medium underline decoration-border-strong underline-offset-4 group-hover:decoration-accent">{p.part_number}{p.revision ? ` rev ${p.revision}` : ""}</div>
                    <div className="truncate text-sm text-muted">{p.name}{p.material ? ` · ${p.material}` : ""}</div>
                  </Link>
                  <StageBars stages={st?.stages ?? []} required={req} label={p.part_number} />
                  {supervisor ? (
                    <PartDialog workOrderId={wo.id} initial={{ id: p.id, work_order_id: wo.id, name: p.name, part_number: p.part_number, revision: p.revision ?? "", material: p.material ?? "", material_size: p.material_size ?? "", quantity: p.quantity ? String(p.quantity) : "", operations: p.operations.join(", ") }} />
                  ) : null}
                </li>
              );
            })}
          </ul>
          <CalcFooter items={[{ label: "Complete", value: `${totalFinished}/${all.reduce((s, p) => s + p.required, 0) || wo.quantity_ordered}` }, { label: "Cut", value: totalCut }]} />
          </>
        )}
      </section>

      {sheets ? (
        <section className="mb-10">
          <SectionHeading title="Work order sheet" icon={FileText} count={sheets.length} />
          <WorkOrderSheets orgId={ctx.org.id} orgName={ctx.org.name} workOrderId={wo.id} sheets={sheets} blanks={blanks} />
        </section>
      ) : null}

      <section>
        <SectionHeading title="Recent production" icon={Factory} actions={<a className="inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline sm:min-h-0" href={`/api/export/production?wo=${wo.id}`}>Export CSV</a>} />
        <LogTable ctx={ctx} rows={logs} showDepartment showStock emptyText="Logs for this work order appear here." />
      </section>
    </div>
  );
}
