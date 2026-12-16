import { Cog, Table2, LayoutGrid, Disc3, Tag, CircleDot, StickyNote } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/workspace/page-header";
import { ViewTabs } from "@/components/workspace/view-tabs";
import { DataTable, Row, Cell, RowGroup, type Column } from "@/components/workspace/data-table";
import { GalleryView } from "@/components/workspace/gallery-view";
import { SectionHeading, CalcFooter } from "@/components/workspace/section";
import { StatusChip } from "@/components/workspace/chip";
import { IconTile } from "@/components/workspace/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { MachineDialog } from "@/features/admin/components/library-forms";
import { naturalCompare } from "@/lib/machines";
import { MACHINE_STATUS, departmentTone } from "@/lib/chips";
import { getDepartmentModule } from "@/features/registry";

export const metadata = { title: "Machines" };

export default async function MachinesPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const ctx = await requireSession("admin");
  const view = (await searchParams).view === "gallery" ? "gallery" : "table";
  const [{ data: machines }, { data: departments }] = await Promise.all([
    ctx.supabase.from("machines").select("*").eq("organization_id", ctx.org.id).order("department").order("name"),
    ctx.supabase.from("departments").select("key, name").eq("organization_id", ctx.org.id).neq("key", "shipping").order("sort_order"),
  ]);
  const deptName = new Map((departments ?? []).map((d) => [d.key, d.name]));
  const sorted = [...(machines ?? [])].sort((a, b) => a.department.localeCompare(b.department) || naturalCompare(a.name, b.name));
  const groups = new Map<string, typeof sorted>();
  for (const m of sorted) groups.set(m.department, [...(groups.get(m.department) ?? []), m]);
  const edit = (m: (typeof sorted)[number]) => (
    <MachineDialog departments={departments ?? []} initial={{ id: m.id, name: m.name, department: m.department, machine_type: m.machine_type ?? "", status: m.status === "down" ? "maintenance" : m.status, notes: m.notes ?? "" }} />
  );
  const columns: Column[] = [
    { key: "name", label: "Name", icon: Disc3 },
    { key: "type", label: "Type", icon: Tag },
    { key: "status", label: "Status", icon: CircleDot },
    { key: "notes", label: "Notes", icon: StickyNote },
    { key: "edit", label: "Edit", srOnly: true, className: "w-0" },
  ];
  const footer = (list: typeof sorted) => [
    { label: "Count", value: list.length },
    { label: "Available", value: list.filter((m) => m.status === "active").length },
    { label: "Out of service", value: list.filter((m) => ["crashed", "maintenance", "down"].includes(m.status)).length },
  ];
  return (
    <div>
      <PageHeader icon={Cog} tone="gray" title="Machines" description="Machines appear in each department's log forms." actions={<MachineDialog departments={departments ?? []} />} />
      <ViewTabs
        label="Views"
        active={view}
        items={[
          { key: "table", label: "Table", href: "/admin/machines", icon: Table2 },
          { key: "gallery", label: "Gallery", href: "/admin/machines?view=gallery", icon: LayoutGrid },
        ]}
      />
      {!sorted.length ? (
        <EmptyState icon={Cog} title="No machines yet" description="Add the saws, lathes and mills on your floor." />
      ) : view === "gallery" ? (
        <div className="space-y-10">
          {[...groups.entries()].map(([dept, list]) => {
            const mod = getDepartmentModule(dept);
            return (
              <section key={dept} aria-labelledby={`g-${dept}`}>
                <SectionHeading id={`g-${dept}`} title={deptName.get(dept) ?? dept} icon={mod?.icon} count={list.length} />
                <GalleryView columns="tiles" label={`${deptName.get(dept) ?? dept} machines`}>
                  {list.map((m) => (
                    <li key={m.id} className="flex flex-col rounded-lg border border-border bg-canvas p-3 transition-shadow duration-150 hover:shadow-lift">
                      <div className="flex items-start gap-2.5">
                        {mod ? <IconTile icon={mod.icon} tone={departmentTone(dept)} size="sm" /> : null}
                        <div className="min-w-0">
                          <div className="truncate font-semibold">{m.name}</div>
                          <div className="truncate text-xs text-muted">{m.machine_type ?? "—"}</div>
                        </div>
                      </div>
                      <div className="mt-3"><StatusChip size="sm" spec={MACHINE_STATUS[m.status]} /></div>
                      {m.notes ? <p className="mt-2 line-clamp-2 text-xs text-muted">{m.notes}</p> : null}
                      <div className="mt-auto flex justify-end pt-2">{edit(m)}</div>
                    </li>
                  ))}
                </GalleryView>
                <CalcFooter items={footer(list)} />
              </section>
            );
          })}
        </div>
      ) : (
        <DataTable bodies bordered caption="Machines by department" columns={columns} minWidth={640} footer={groups.size > 1 ? <CalcFooter items={footer(sorted)} /> : undefined}>
          {[...groups.entries()].map(([dept, list]) => (
            <RowGroup key={dept} title={deptName.get(dept) ?? dept} icon={getDepartmentModule(dept)?.icon} count={list.length} colSpan={columns.length} footer={footer(list)}>
              {list.map((m) => (
                <Row key={m.id}>
                  <Cell primary className="whitespace-nowrap">{m.name}</Cell>
                  <Cell label="Type" className="text-muted">{m.machine_type ?? "—"}</Cell>
                  <Cell label="Status"><StatusChip size="sm" spec={MACHINE_STATUS[m.status]} /></Cell>
                  <Cell label="Notes" className="max-w-64 truncate text-muted">{m.notes ?? ""}</Cell>
                  <Cell className="text-right">{edit(m)}</Cell>
                </Row>
              ))}
            </RowGroup>
          ))}
        </DataTable>
      )}
    </div>
  );
}
