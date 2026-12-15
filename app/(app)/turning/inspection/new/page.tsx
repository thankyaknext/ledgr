import { Ruler } from "lucide-react";
import Link from "next/link";
import { requireDepartment } from "@/lib/auth/department";
import { PageHeader } from "@/components/ui/page-header";
import { machinesFor, recentJobs, type JobOption } from "@/features/production/queries";
import { InspectionForm } from "@/features/turning/components/inspection-form";

export const metadata = { title: "New inspection" };

export default async function NewInspectionPage({ searchParams }: { searchParams: Promise<{ type?: string; setup?: string }> }) {
  const ctx = await requireDepartment("turning");
  const sp = await searchParams;
  const [recent, machines, { data: tools }] = await Promise.all([
    recentJobs(ctx, "turning"),
    machinesFor(ctx, "turning"),
    ctx.supabase.from("tools").select("id, station, description, machine_id").eq("organization_id", ctx.org.id).eq("active", true).order("station"),
  ]);
  let initialJob: JobOption | null = recent[0] ?? null;
  let setupId: string | null = null;
  let machineId: string | null = null;
  if (sp.setup && /^[0-9a-f-]{36}$/i.test(sp.setup)) {
    const { data: s } = await ctx.supabase
      .from("setups")
      .select("id, machine_id, part_id, parts:parts!setups_organization_id_part_id_fkey(part_number, name, quantity), work_orders:work_orders!setups_organization_id_work_order_id_fkey(id, number, customer, quantity_ordered)")
      .eq("id", sp.setup)
      .maybeSingle();
    if (s?.parts && s.work_orders) {
      setupId = s.id;
      machineId = s.machine_id;
      initialJob = { partId: s.part_id, workOrderId: s.work_orders.id, workOrderNumber: s.work_orders.number, partNumber: s.parts.part_number, partName: s.parts.name, customer: s.work_orders.customer, quantity: s.parts.quantity ?? s.work_orders.quantity_ordered };
    }
  }
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader icon={Ruler} tone="blue" eyebrow={<Link href="/turning/inspection" className="hover:underline">Inspection</Link>} title="New inspection" description="Results are checked against the drawing tolerances as you type." />
      <InspectionForm
        recent={recent}
        machines={machines}
        tools={tools ?? []}
        initialJob={initialJob}
        initialType={sp.type === "tight_tolerance" ? "tight_tolerance" : "first_run"}
        initialSetupId={setupId}
        initialMachineId={machineId}
        warnFraction={Number(ctx.settings.inspection_warn_fraction)}
      />
    </div>
  );
}
