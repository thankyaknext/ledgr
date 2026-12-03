import Link from "next/link";
import { Wrench } from "lucide-react";
import { requireDepartment } from "@/lib/auth/department";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { MaintenanceForm } from "@/features/maintenance/components/maintenance-form";
import { MAINTENANCE_TYPE_LABEL } from "@/features/maintenance/schema";
import { localDay } from "@/lib/time/duration";
import { cn } from "@/lib/utils";
import { MACHINE_STATUS_LABEL, naturalCompare } from "@/lib/machines";

export const metadata = { title: "Maintenance" };

export default async function MaintenancePage({ searchParams }: { searchParams: Promise<{ machine?: string }> }) {
  const ctx = await requireDepartment("maintenance");
  const machineFilter = (await searchParams).machine;
  const { data: machines } = await ctx.supabase.from("machines").select("id, name, status, department").eq("organization_id", ctx.org.id).neq("status", "retired").order("name");
  const selected = (machines ?? []).find((m) => m.id === machineFilter);
  let q = ctx.supabase
    .from("maintenance_logs")
    .select("id, performed_on, type, description, downtime_minutes, photo_path, machines:machines!maintenance_logs_organization_id_machine_id_fkey(id, name), profiles:profiles!maintenance_logs_technician_id_fkey(full_name)")
    .eq("organization_id", ctx.org.id)
    .is("deleted_at", null);
  if (selected) q = q.eq("machine_id", selected.id);
  const { data: logs } = await q.order("performed_on", { ascending: false }).order("created_at", { ascending: false }).limit(100);
  const paths = (logs ?? []).map((l) => l.photo_path).filter((p): p is string => Boolean(p));
  const { data: signed } = paths.length ? await ctx.supabase.storage.from("shop-photos").createSignedUrls(paths, 3600) : { data: [] };
  const url = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  const totalDowntime = (logs ?? []).reduce((s, l) => s + l.downtime_minutes, 0);
  const dfmt = new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeZone: "UTC" });

  return (
    <div>
      <PageHeader title="Maintenance" description="Machine maintenance log. Preventive schedules, work requests and spare parts come later." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
        <Card className="h-fit">
          <CardHeader><CardTitle>Log maintenance</CardTitle></CardHeader>
          <CardContent>
            <MaintenanceForm orgId={ctx.org.id} machines={machines ?? []} today={localDay(new Date().toISOString(), ctx.settings.timezone)} defaultMachineId={selected?.id} />
          </CardContent>
        </Card>
        <div>
          <nav className="mb-3 flex flex-wrap gap-1.5" aria-label="Filter by machine">
            <Link href="/maintenance" aria-current={!selected ? "page" : undefined} className={cn("rounded-md border px-2.5 py-1.5 text-sm", !selected ? "border-accent bg-accent-soft font-medium text-accent" : "border-border hover:bg-surface")}>All machines</Link>
            {[...(machines ?? [])].sort((a, b) => naturalCompare(a.name, b.name)).map((m) => (
              <Link key={m.id} href={`/maintenance?machine=${m.id}`} aria-current={selected?.id === m.id ? "page" : undefined} className={cn("rounded-md border px-2.5 py-1.5 text-sm", selected?.id === m.id ? "border-accent bg-accent-soft font-medium text-accent" : "border-border hover:bg-surface")}>
                {m.name}{m.status === "active" ? "" : ` · ${MACHINE_STATUS_LABEL[m.status].toLowerCase()}`}
              </Link>
            ))}
          </nav>
          <h2 className="mb-3 text-sm font-semibold">{selected ? `${selected.name} history` : "Recent maintenance"} <span className="font-normal text-muted">· {Math.round(totalDowntime / 6) / 10} h downtime</span></h2>
          {!logs?.length ? (
            <EmptyState icon={Wrench} title="No maintenance logged" description="Repairs, inspections and lubrication show up here per machine." />
          ) : (
            <ul className="space-y-2">
              {logs.map((l) => (
                <li key={l.id} className="rounded-lg border border-border p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Link href={`/maintenance?machine=${l.machines?.id}`} className="font-medium hover:underline">{l.machines?.name}</Link>
                      <Badge tone={l.type === "repair" ? "warning" : "neutral"}>{MAINTENANCE_TYPE_LABEL[l.type]}</Badge>
                    </div>
                    <span className="text-sm text-muted">{dfmt.format(new Date(`${l.performed_on}T12:00:00Z`))}</span>
                  </div>
                  <p className="mt-1.5 text-sm">{l.description}</p>
                  <div className="mt-1.5 flex items-center justify-between text-xs text-muted">
                    <span>{l.profiles?.full_name} · {l.downtime_minutes} min downtime</span>
                    {l.photo_path && url.get(l.photo_path) ? <a className="font-medium text-accent hover:underline" href={url.get(l.photo_path)!} target="_blank" rel="noreferrer">View photo</a> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
