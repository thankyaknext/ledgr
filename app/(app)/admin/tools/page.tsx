import { Hammer, Hash, FileText, Disc3, Wrench, Gem, Gauge } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/workspace/page-header";
import { DataTable, Row, Cell, RowGroup, MoreCell, type Column } from "@/components/workspace/data-table";
import { CalcFooter } from "@/components/workspace/section";
import { Chip } from "@/components/workspace/chip";
import { naturalCompare } from "@/lib/machines";
import { EmptyState } from "@/components/ui/empty-state";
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
  const groups = new Map<string, NonNullable<typeof tools>>();
  for (const t of tools ?? []) {
    const k = t.machine_id ? (mName.get(t.machine_id) ?? "Unknown") : "Any lathe";
    groups.set(k, [...(groups.get(k) ?? []), t]);
  }
  const columns: Column[] = [
    { key: "station", label: "Station", icon: Hash },
    { key: "desc", label: "Description", icon: FileText },
    { key: "op", label: "Operation", icon: Wrench },
    { key: "insert", label: "Insert", icon: Gem },
    { key: "life", label: "Life / edge", icon: Gauge, className: "text-right" },
    { key: "edit", label: "Edit", srOnly: true, className: "w-0" },
    { key: "more", label: "More", srOnly: true, className: "w-0 p-0" },
  ];
  return (
    <div>
      <PageHeader icon={Hammer} tone="teal" title="Tools library" description="Lathe tools, their default inserts and expected life." actions={<ToolDialog machines={machines ?? []} />} />
      {!tools?.length ? (
        <EmptyState icon={Hammer} title="No tools yet" description="Add the tools in each lathe's turret." />
      ) : (
        <DataTable bodies bordered caption="Tools by machine" columns={columns} minWidth={760} footer={<CalcFooter items={[{ label: "Tools", value: tools.length }, { label: "Active", value: tools.filter((t) => t.active).length }]} />}>
          {[...groups.entries()].sort(([a], [b]) => naturalCompare(a, b)).map(([machine, list]) => (
            <RowGroup key={machine} title={machine} icon={Disc3} count={list.length} colSpan={columns.length}>
              {list.map((t) => (
                <Row key={t.id} className={t.active ? undefined : "opacity-60"}>
                  <Cell primary className="whitespace-nowrap tabular">
                    {t.station}
                    {t.active ? null : <Chip size="sm" tone="gray" className="ml-2">Inactive</Chip>}
                  </Cell>
                  <Cell label="Description">{t.description}</Cell>
                  <Cell label="Operation"><Chip size="sm" tone="teal">{TOOL_OP_LABEL[t.operation]}</Chip></Cell>
                  <Cell label="Insert" more className="text-muted">{t.default_insert ?? "—"} · {t.edges_per_insert} edge{t.edges_per_insert === 1 ? "" : "s"}</Cell>
                  <Cell label="Life / edge" className="text-right tabular">{t.expected_life_pieces ?? "—"}</Cell>
                  <Cell className="text-right">
                    <ToolDialog
                      machines={machines ?? []}
                      initial={{ id: t.id, machine_id: t.machine_id ?? "", station: t.station, description: t.description, holder: t.holder ?? "", operation: t.operation, default_insert: t.default_insert ?? "", edges_per_insert: String(t.edges_per_insert), expected_life_pieces: t.expected_life_pieces ? String(t.expected_life_pieces) : "", active: t.active }}
                    />
                  </Cell>
                  <MoreCell />
                </Row>
              ))}
            </RowGroup>
          ))}
        </DataTable>
      )}
    </div>
  );
}
