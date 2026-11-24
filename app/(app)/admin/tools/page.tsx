import { Hammer } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import { ToolDialog } from "@/features/admin/components/library-forms";
import { TOOL_OP_LABEL } from "@/features/turning/schema";

export const metadata = { title: "Tools" };

export default async function AdminToolsPage() {
  const ctx = await requireSession("admin");
  const [{ data: tools }, { data: machines }] = await Promise.all([
    ctx.supabase.from("tools").select("*").eq("organization_id", ctx.org.id).order("station"),
    ctx.supabase.from("machines").select("id, name").eq("organization_id", ctx.org.id).eq("department", "turning").order("name"),
  ]);
  const mName = new Map((machines ?? []).map((m) => [m.id, m.name]));
  return (
    <div>
      <PageHeader title="Tools library" description="Lathe tools, their default inserts and expected life." actions={<ToolDialog machines={machines ?? []} />} />
      {!tools?.length ? (
        <EmptyState icon={Hammer} title="No tools yet" description="Add the tools in each lathe's turret." />
      ) : (
        <TableWrap>
          <Table>
            <THead><tr><TH>Station</TH><TH>Description</TH><TH>Machine</TH><TH>Operation</TH><TH>Insert</TH><TH className="text-right">Life / edge</TH><TH /><TH /></tr></THead>
            <tbody>
              {tools.map((t) => (
                <TR key={t.id}>
                  <TD className="font-medium tabular">{t.station}</TD>
                  <TD>{t.description}</TD>
                  <TD>{t.machine_id ? mName.get(t.machine_id) : "Any"}</TD>
                  <TD>{TOOL_OP_LABEL[t.operation]}</TD>
                  <TD className="text-muted">{t.default_insert ?? "—"} · {t.edges_per_insert} edge{t.edges_per_insert === 1 ? "" : "s"}</TD>
                  <TD className="text-right tabular">{t.expected_life_pieces ?? "—"}</TD>
                  <TD>{t.active ? null : <Badge>Inactive</Badge>}</TD>
                  <TD className="text-right">
                    <ToolDialog
                      machines={machines ?? []}
                      initial={{ id: t.id, machine_id: t.machine_id ?? "", station: t.station, description: t.description, holder: t.holder ?? "", operation: t.operation, default_insert: t.default_insert ?? "", edges_per_insert: String(t.edges_per_insert), expected_life_pieces: t.expected_life_pieces ? String(t.expected_life_pieces) : "", active: t.active }}
                    />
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
