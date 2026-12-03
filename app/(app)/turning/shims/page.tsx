import { Layers } from "lucide-react";
import { requireDepartment } from "@/lib/auth/department";
import { PageHeader } from "@/components/ui/page-header";
import { LinkTabs } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getDepartmentModule } from "@/features/registry";
import { machinesFor, recentJobs } from "@/features/production/queries";
import { ShimForm } from "@/features/turning/components/shim-form";
import { SHIM_LOCATION_LABEL } from "@/features/turning/schema";

export const metadata = { title: "Shims" };

export default async function ShimsPage() {
  const ctx = await requireDepartment("turning");
  const mod = getDepartmentModule("turning")!;
  const [machines, recent, { data: tools }, { data: logs }] = await Promise.all([
    machinesFor(ctx, "turning"),
    recentJobs(ctx, "turning"),
    ctx.supabase.from("tools").select("id, station, description, machine_id").eq("organization_id", ctx.org.id).eq("active", true).order("station"),
    ctx.supabase
      .from("shim_logs")
      .select("id, location, items, total_thickness, recorded_at, reason, machines:machines!shim_logs_organization_id_machine_id_fkey(name), tools:tools!shim_logs_organization_id_tool_id_fkey(station, description), parts:parts!shim_logs_organization_id_part_id_fkey(part_number), work_orders:work_orders!shim_logs_organization_id_work_order_id_fkey(number), profiles:profiles!shim_logs_recorded_by_fkey(full_name)")
      .eq("organization_id", ctx.org.id)
      .is("deleted_at", null)
      .order("recorded_at", { ascending: false })
      .limit(30),
  ]);
  const fmt = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: ctx.settings.timezone });
  return (
    <div>
      <PageHeader title="Turning" description="Tool-height and workholding shims, so the same stack can be repeated." />
      <LinkTabs items={mod.sections} active="shims" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Record shims</CardTitle></CardHeader>
          <CardContent><ShimForm machines={machines} tools={tools ?? []} recent={recent} /></CardContent>
        </Card>
        <div>
          <h2 className="mb-3 text-sm font-semibold">Recent shim stacks</h2>
          {!logs?.length ? (
            <EmptyState icon={Layers} title="No shims recorded" description="Stacks you record appear here and are suggested next time." />
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {logs.map((l) => (
                <li key={l.id} className="px-4 py-3 text-sm">
                  <div className="flex justify-between gap-2">
                    <span className="font-medium">{l.machines?.name}{l.tools ? ` · ${l.tools.station} ${l.tools.description}` : ""}</span>
                    <span className="font-semibold tabular">{Number(l.total_thickness).toFixed(4)} in</span>
                  </div>
                  <div className="text-muted">
                    {SHIM_LOCATION_LABEL[l.location]} · {(l.items as { thickness: number; quantity: number }[]).map((i) => `${i.quantity}×${i.thickness}`).join(" + ")}
                  </div>
                  <div className="text-xs text-muted">{fmt.format(new Date(l.recorded_at))} · {l.profiles?.full_name}{l.parts ? ` · ${l.work_orders?.number} ${l.parts.part_number}` : ""}{l.reason ? ` · ${l.reason}` : ""}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
