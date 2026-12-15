import { Layers, Disc3, Ruler, MapPin, UserRound, CalendarClock } from "lucide-react";
import { requireDepartment } from "@/lib/auth/department";
import { DepartmentHeader } from "@/features/workspace/department-header";
import { DataTable, Row, Cell, MoreCell } from "@/components/workspace/data-table";
import { SectionHeading } from "@/components/workspace/section";
import { Chip, PersonChip } from "@/components/workspace/chip";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { machinesFor, recentJobs } from "@/features/production/queries";
import { ShimForm } from "@/features/turning/components/shim-form";
import { SHIM_LOCATION_LABEL } from "@/features/turning/schema";

export const metadata = { title: "Shims" };

export default async function ShimsPage() {
  const ctx = await requireDepartment("turning");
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
      <DepartmentHeader department="turning" active="shims" description="Tool-height and workholding shims, so the same stack can be repeated." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Record shims</CardTitle></CardHeader>
          <CardContent><ShimForm machines={machines} tools={tools ?? []} recent={recent} /></CardContent>
        </Card>
        <div className="min-w-0">
          <SectionHeading title="Recent shim stacks" icon={Layers} count={logs?.length ?? 0} />
          {!logs?.length ? (
            <EmptyState icon={Layers} title="No shims recorded" description="Stacks you record appear here and are suggested next time." />
          ) : (
            <DataTable
              caption="Recent shim stacks"
              minWidth={720}
              bordered
              columns={[
                { key: "tool", label: "Machine · tool", icon: Disc3 },
                { key: "stack", label: "Stack", icon: Ruler },
                { key: "where", label: "Location", icon: MapPin },
                { key: "by", label: "Recorded", icon: UserRound },
                { key: "when", label: "When", icon: CalendarClock },
                { key: "more", label: "More", srOnly: true, className: "w-0 p-0" },
              ]}
            >
              {logs.map((l) => (
                <Row key={l.id}>
                  <Cell primary>{l.machines?.name}{l.tools ? <span className="font-normal text-muted"> · {l.tools.station} {l.tools.description}</span> : null}</Cell>
                  <Cell label="Stack">
                    <span className="flex flex-col items-end md:items-start">
                      <span className="font-semibold tabular">{Number(l.total_thickness).toFixed(4)} in</span>
                      <span className="text-xs text-muted tabular">{(l.items as { thickness: number; quantity: number }[]).map((i) => `${i.quantity}×${i.thickness}`).join(" + ")}</span>
                    </span>
                  </Cell>
                  <Cell label="Location"><Chip size="sm" tone="gray">{SHIM_LOCATION_LABEL[l.location]}</Chip></Cell>
                  <Cell label="Recorded" more><PersonChip name={l.profiles?.full_name} />{l.parts ? <span className="block text-xs text-muted">{l.work_orders?.number} {l.parts.part_number}{l.reason ? ` · ${l.reason}` : ""}</span> : null}</Cell>
                  <Cell label="When" more className="whitespace-nowrap text-muted">{fmt.format(new Date(l.recorded_at))}</Cell>
                  <MoreCell />
                </Row>
              ))}
            </DataTable>
          )}
        </div>
      </div>
    </div>
  );
}
