import { Cog } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import { MachineDialog } from "@/features/admin/components/library-forms";

export const metadata = { title: "Machines" };

export default async function MachinesPage() {
  const ctx = await requireSession("admin");
  const [{ data: machines }, { data: departments }] = await Promise.all([
    ctx.supabase.from("machines").select("*").eq("organization_id", ctx.org.id).order("department").order("name"),
    ctx.supabase.from("departments").select("key, name").eq("organization_id", ctx.org.id).order("sort_order"),
  ]);
  const deptName = new Map((departments ?? []).map((d) => [d.key, d.name]));
  return (
    <div>
      <PageHeader title="Machines" description="Machines appear in each department's log forms." actions={<MachineDialog departments={departments ?? []} />} />
      {!machines?.length ? (
        <EmptyState icon={Cog} title="No machines yet" description="Add the saws, lathes and mills on your floor." />
      ) : (
        <TableWrap>
          <Table>
            <THead><tr><TH>Name</TH><TH>Department</TH><TH>Type</TH><TH>Status</TH><TH /></tr></THead>
            <tbody>
              {machines.map((m) => (
                <TR key={m.id}>
                  <TD className="font-medium">{m.name}</TD>
                  <TD>{deptName.get(m.department) ?? m.department}</TD>
                  <TD className="text-muted">{m.machine_type ?? "—"}</TD>
                  <TD><Badge tone={m.status === "active" ? "success" : m.status === "down" ? "danger" : "neutral"}>{m.status === "active" ? "Active" : m.status === "down" ? "Down" : "Retired"}</Badge></TD>
                  <TD className="text-right">
                    <MachineDialog departments={departments ?? []} initial={{ id: m.id, name: m.name, department: m.department, machine_type: m.machine_type ?? "", status: m.status, notes: m.notes ?? "" }} />
                  </TD>
                </TR>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      )}
    </div>
  );
}
