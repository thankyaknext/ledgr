import Link from "next/link";
import { Wrench, Table2, KanbanSquare, CalendarDays, Disc3, Tag, FileText, UserRound, Timer, Camera } from "lucide-react";
import { requireDepartment } from "@/lib/auth/department";
import { DepartmentHeader } from "@/features/workspace/department-header";
import { DataTable, Row, Cell, MoreCell, type Column } from "@/components/workspace/data-table";
import { BoardView, BoardCard } from "@/components/workspace/board-view";
import { ViewPills } from "@/components/workspace/view-tabs";
import { CalcFooter, SectionHeading } from "@/components/workspace/section";
import { StatusChip, PersonChip } from "@/components/workspace/chip";
import { MACHINE_STATUS, MAINTENANCE_TYPE } from "@/lib/chips";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { MaintenanceForm } from "@/features/maintenance/components/maintenance-form";
import { MAINTENANCE_TYPES } from "@/features/maintenance/schema";
import { localDay } from "@/lib/time/duration";
import { cn } from "@/lib/utils";
import { naturalCompare } from "@/lib/machines";

export const metadata = { title: "Maintenance" };

export default async function MaintenancePage({ searchParams }: { searchParams: Promise<{ machine?: string; view?: string }> }) {
  const ctx = await requireDepartment("maintenance");
  const sp = await searchParams;
  const machineFilter = sp.machine;
  const view = sp.view === "board" ? "board" : "table";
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

  const qs = (o: { machine?: string; view?: string }) => {
    const p = new URLSearchParams();
    if (o.machine) p.set("machine", o.machine);
    if (o.view && o.view !== "table") p.set("view", o.view);
    const s = p.toString();
    return s ? `/maintenance?${s}` : "/maintenance";
  };
  const date = (d: string) => dfmt.format(new Date(`${d}T12:00:00Z`));
  const photo = (l: NonNullable<typeof logs>[number]) =>
    l.photo_path && url.get(l.photo_path) ? <a className="font-medium text-accent underline-offset-4 hover:underline" href={url.get(l.photo_path)!} target="_blank" rel="noreferrer">View photo</a> : null;
  const columns: Column[] = [
    { key: "machine", label: "Machine", icon: Disc3 },
    { key: "type", label: "Type", icon: Tag },
    { key: "what", label: "Work done", icon: FileText },
    { key: "tech", label: "Technician", icon: UserRound },
    { key: "date", label: "Date", icon: CalendarDays },
    { key: "down", label: "Downtime", icon: Timer, className: "text-right" },
    { key: "photo", label: "Photo", icon: Camera },
    { key: "more", label: "More", srOnly: true, className: "w-0 p-0" },
  ];

  return (
    <div>
      <DepartmentHeader department="maintenance" active="log" description="Machine maintenance log. Preventive schedules, work requests and spare parts come later." />
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
        <Card className="h-fit">
          <CardHeader><CardTitle>Log maintenance</CardTitle></CardHeader>
          <CardContent>
            <MaintenanceForm orgId={ctx.org.id} machines={machines ?? []} today={localDay(new Date().toISOString(), ctx.settings.timezone)} defaultMachineId={selected?.id} />
          </CardContent>
        </Card>
        <div className="min-w-0">
          <nav className="mb-4 flex gap-1.5 overflow-x-auto pb-1 scrollbar-thin" aria-label="Filter by machine">
            <Link href={qs({ view })} aria-current={!selected ? "page" : undefined} className={cn("inline-flex h-11 shrink-0 items-center rounded-full border px-3 text-sm sm:h-8", !selected ? "border-chip-teal-bd bg-chip-teal-bg font-medium text-chip-teal-fg" : "border-border hover:bg-hover")}>All machines</Link>
            {[...(machines ?? [])].sort((a, b) => naturalCompare(a.name, b.name)).map((m) => (
              <Link key={m.id} href={qs({ machine: m.id, view })} aria-current={selected?.id === m.id ? "page" : undefined} className={cn("inline-flex h-11 shrink-0 items-center rounded-full border px-3 text-sm sm:h-8", selected?.id === m.id ? "border-chip-teal-bd bg-chip-teal-bg font-medium text-chip-teal-fg" : "border-border hover:bg-hover")}>
                {m.name}{m.status === "active" ? "" : ` · ${MACHINE_STATUS[m.status].label.toLowerCase()}`}
              </Link>
            ))}
          </nav>
          <SectionHeading
            title={selected ? `${selected.name} history` : "Recent maintenance"}
            icon={Wrench}
            count={logs?.length ?? 0}
            actions={<ViewPills label="Views" active={view} items={[{ key: "table", label: "Table", href: qs({ machine: selected?.id }), icon: Table2 }, { key: "board", label: "By type", href: qs({ machine: selected?.id, view: "board" }), icon: KanbanSquare }]} />}
          />
          {!logs?.length ? (
            <EmptyState icon={Wrench} title="No maintenance logged" description="Repairs, inspections and lubrication show up here per machine." />
          ) : view === "board" ? (
            <BoardView
              label="Maintenance by type"
              hideEmpty
              columns={MAINTENANCE_TYPES.map((t) => ({
                key: t,
                title: MAINTENANCE_TYPE[t].label,
                tone: MAINTENANCE_TYPE[t].tone,
                cards: logs.filter((l) => l.type === t).map((l) => (
                  <BoardCard key={l.id} title={l.machines?.name ?? "—"} icon={Disc3} meta={<>{date(l.performed_on)} · {l.downtime_minutes} min</>}>
                    <p className="mt-1 line-clamp-3 text-sm text-muted">{l.description}</p>
                    <div className="mt-2 flex items-center justify-between text-xs text-muted"><span>{l.profiles?.full_name}</span>{photo(l)}</div>
                  </BoardCard>
                )),
              }))}
            />
          ) : (
            <DataTable
              bordered
              caption="Maintenance log"
              minWidth={760}
              columns={columns}
              footer={<CalcFooter items={[{ label: "Entries", value: logs.length }, { label: "Downtime", value: `${Math.round(totalDowntime / 6) / 10} h` }, { label: "Repairs", value: logs.filter((l) => l.type === "repair").length }]} />}
            >
              {logs.map((l) => (
                <Row key={l.id}>
                  <Cell primary className="whitespace-nowrap"><Link href={qs({ machine: l.machines?.id, view })} className="underline decoration-border-strong underline-offset-4 hover:decoration-accent">{l.machines?.name}</Link></Cell>
                  <Cell label="Type"><StatusChip spec={MAINTENANCE_TYPE[l.type]} size="sm" /></Cell>
                  <Cell label="Work done" className="min-w-56 text-sm">{l.description}</Cell>
                  <Cell label="Technician" more className="whitespace-nowrap"><PersonChip name={l.profiles?.full_name} /></Cell>
                  <Cell label="Date" className="whitespace-nowrap tabular text-muted">{date(l.performed_on)}</Cell>
                  <Cell label="Downtime" className="text-right tabular">{l.downtime_minutes} min</Cell>
                  <Cell label="Photo" more>{photo(l) ?? <span className="text-subtle">—</span>}</Cell>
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
