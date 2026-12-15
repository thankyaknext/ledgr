import Link from "next/link";
import { Hammer, Disc3 } from "lucide-react";
import { requireDepartment } from "@/lib/auth/department";
import { atLeast } from "@/lib/auth/roles";
import { DepartmentHeader } from "@/features/workspace/department-header";
import { SectionHeading } from "@/components/workspace/section";
import { GalleryView } from "@/components/workspace/gallery-view";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { toolsWithStats } from "@/features/turning/queries";
import { recentJobs } from "@/features/production/queries";
import { TOOL_OP_LABEL } from "@/features/turning/schema";
import { ChangeInsertDialog } from "@/features/turning/components/change-insert-dialog";
import { LifeBadge, LifeBar } from "@/features/turning/components/tool-life";

export const metadata = { title: "Tools & inserts" };

export default async function ToolsPage() {
  const ctx = await requireDepartment("turning");
  const [{ tools }, recent] = await Promise.all([toolsWithStats(ctx), recentJobs(ctx, "turning")]);
  const groups = new Map<string, typeof tools>();
  for (const t of tools) groups.set(t.machineName, [...(groups.get(t.machineName) ?? []), t]);
  const attention = tools.filter((t) => t.stats?.life_status === "over" || t.stats?.life_status === "near").length;

  return (
    <div>
      <DepartmentHeader
        department="turning"
        active="tools"
        description={attention ? `${attention} ${attention === 1 ? "tool needs" : "tools need"} attention. Change an insert from its card; pieces per edge are counted from the production log.` : "Per-tool insert history. Pieces per edge are counted from the production log between changes."}
        actions={atLeast(ctx.role, "admin") ? <Button asChild variant="secondary"><Link href="/admin/tools">Manage tools</Link></Button> : null}
      />
      {tools.length === 0 ? (
        <EmptyState icon={Hammer} title="No tools yet" description="An admin adds lathe tools under Admin → Tools." />
      ) : (
        [...groups.entries()].sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true })).map(([machine, list]) => (
          <section key={machine} className="mb-10">
            <SectionHeading title={machine} icon={Disc3} count={list.length} />
            <GalleryView label={`${machine} tools`}>
              {list.map(({ tool, stats, current }) => (
                <li key={tool.id} className="flex flex-col gap-3 rounded-lg border border-border bg-canvas p-4 transition-shadow duration-150 hover:shadow-lift">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/turning/tools/${tool.id}`} className="min-w-0 hover:underline">
                      <div className="font-semibold"><span className="tabular">{tool.station}</span> · {tool.description}</div>
                      <div className="text-xs text-muted">{TOOL_OP_LABEL[tool.operation]}{tool.holder ? ` · ${tool.holder}` : ""}</div>
                    </Link>
                    <LifeBadge status={stats?.life_status ?? null} />
                  </div>
                  <div className="text-sm">
                    {current ? (
                      <span>{current.insert_designation}{current.grade ? ` ${current.grade}` : ""} · edge {current.edge_number}/{current.edges_total}</span>
                    ) : (
                      <span className="text-muted">No insert change recorded</span>
                    )}
                  </div>
                  <LifeBar current={current?.pieces_run ?? 0} expected={tool.expected_life_pieces} />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-muted">
                      Avg {stats?.avg_pieces_per_edge ?? "—"} pcs/edge{stats?.avg_pieces_per_insert ? ` · ${stats.avg_pieces_per_insert} pcs/insert` : ""}
                    </span>
                    <ChangeInsertDialog
                      size="sm"
                      recent={recent}
                      defaultJob={recent[0] ?? null}
                      tool={{ id: tool.id, station: tool.station, description: tool.description, defaultInsert: tool.default_insert, edgesPerInsert: tool.edges_per_insert, machineName: machine }}
                      current={current ? { designation: current.insert_designation!, grade: current.grade, noseRadius: current.nose_radius, edgeNumber: current.edge_number!, edgesTotal: current.edges_total!, piecesRun: current.pieces_run ?? 0 } : null}
                    />
                  </div>
                </li>
              ))}
            </GalleryView>
          </section>
        ))
      )}
    </div>
  );
}
