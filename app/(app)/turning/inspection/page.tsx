import Link from "next/link";
import { ClipboardCheck, LineChart, ListChecks, Plus, Hash, Tag, CircleDot, Disc3, UserRound, CalendarClock, ShieldCheck, FileText } from "lucide-react";
import { requireDepartment } from "@/lib/auth/department";
import { atLeast } from "@/lib/auth/roles";
import { DepartmentHeader } from "@/features/workspace/department-header";
import { DataTable, Row, Cell, MoreCell, TableGroup } from "@/components/workspace/data-table";
import { SectionHeading } from "@/components/workspace/section";
import { Chip, PersonChip } from "@/components/workspace/chip";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormAlert } from "@/components/ui/form-alert";
import { ResultPill } from "@/features/turning/components/inspection-form";

export const metadata = { title: "Inspection" };

export default async function InspectionPage() {
  const ctx = await requireDepartment("turning");
  const supervisor = atLeast(ctx.role, "supervisor");
  const [{ data: records }, { data: pendingAck }, { data: partNumbers }] = await Promise.all([
    ctx.supabase
      .from("inspection_records")
      .select("id, type, result, piece_number, inspected_at, approved_at, work_orders:work_orders!inspection_records_organization_id_work_order_id_fkey(number), parts:parts!inspection_records_organization_id_part_id_fkey(part_number), machines:machines!inspection_records_organization_id_machine_id_fkey(name), profiles:profiles!inspection_records_inspected_by_fkey(full_name), inspection_measurements(result, acknowledged_at)")
      .eq("organization_id", ctx.org.id)
      .is("deleted_at", null)
      .order("inspected_at", { ascending: false })
      .limit(60),
    ctx.supabase.from("inspection_measurements").select("id", { count: "exact" }).eq("organization_id", ctx.org.id).eq("result", "fail").is("acknowledged_at", null),
    ctx.supabase.from("inspection_characteristics").select("part_number").eq("organization_id", ctx.org.id).eq("active", true),
  ]);
  const awaitingApproval = (records ?? []).filter((r) => r.type === "first_run" && !r.approved_at);
  const pns = [...new Set((partNumbers ?? []).map((p) => p.part_number))].sort();
  const fmt = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: ctx.settings.timezone });

  return (
    <div>
      <DepartmentHeader
        department="turning"
        active="inspection"
        description="First-run and tight-tolerance inspections with automatic pass/fail against the drawing."
        actions={<Button asChild><Link href="/turning/inspection/new"><Plus /> New inspection</Link></Button>}
      />

      {supervisor && ((pendingAck?.length ?? 0) > 0 || awaitingApproval.length > 0) ? (
        <FormAlert tone="warning" title="Needs a supervisor" className="mb-6">
          {(pendingAck?.length ?? 0) > 0 ? `${pendingAck!.length} out-of-tolerance value${pendingAck!.length === 1 ? "" : "s"} to acknowledge. ` : ""}
          {awaitingApproval.length > 0 ? `${awaitingApproval.length} first run${awaitingApproval.length === 1 ? "" : "s"} waiting for approval.` : ""}
        </FormAlert>
      ) : null}

      <div className="mb-6 grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-border p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><ListChecks className="size-4 text-subtle" aria-hidden /> Inspection plans</div>
          <div className="flex flex-wrap gap-1.5">
            {pns.map((pn) => <Link key={pn} href={`/turning/inspection/plan?pn=${encodeURIComponent(pn)}`} className="inline-flex min-h-11 items-center rounded-full border border-border px-3 text-sm hover:bg-hover sm:min-h-8">{pn}</Link>)}
            {supervisor ? <Link href="/turning/inspection/plan" className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-sm text-subtle hover:bg-hover hover:text-text sm:min-h-8"><Plus className="size-4" aria-hidden /> New plan</Link> : null}
          </div>
        </div>
        <div className="rounded-lg border border-border p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><LineChart className="size-4 text-subtle" aria-hidden /> Trends</div>
          <div className="flex flex-wrap gap-1.5">
            {pns.map((pn) => <Link key={pn} href={`/turning/inspection/trend?pn=${encodeURIComponent(pn)}`} className="inline-flex min-h-11 items-center rounded-full border border-border px-3 text-sm hover:bg-hover sm:min-h-8">{pn}</Link>)}
          </div>
        </div>
      </div>

      <SectionHeading title="Recent inspections" icon={ClipboardCheck} count={records?.length ?? 0} />
      {!records?.length ? (
        <EmptyState icon={ClipboardCheck} title="No inspections yet" description="Record the first piece off every new setup." action={<Button asChild><Link href="/turning/inspection/new">New inspection</Link></Button>} />
      ) : (
        (() => {
          const groups = new Map<string, NonNullable<typeof records>>();
          for (const r of records) {
            const k = r.parts?.part_number ?? "—";
            groups.set(k, [...(groups.get(k) ?? []), r]);
          }
          return [...groups.entries()].map(([pn, list]) => {
            const failing = list.filter((r) => r.result === "fail").length;
            const waiting = list.filter((r) => r.type === "first_run" && !r.approved_at).length;
            return (
              <TableGroup
                key={pn}
                title={pn}
                icon={Hash}
                count={list.length}
                footer={[
                  { label: "Pass", value: `${list.filter((r) => r.result === "pass").length}/${list.length}` },
                  { label: "Out of tol.", value: failing },
                  { label: "Awaiting approval", value: waiting },
                ]}
              >
                <DataTable
                  caption={`Inspections for ${pn}`}
                  minWidth={900}
                  columns={[
                    { key: "job", label: "Inspection", icon: FileText },
                    { key: "type", label: "Type", icon: Tag },
                    { key: "result", label: "Result", icon: CircleDot },
                    { key: "approval", label: "Approval", icon: ShieldCheck },
                    { key: "machine", label: "Machine", icon: Disc3 },
                    { key: "by", label: "Inspector", icon: UserRound },
                    { key: "when", label: "When", icon: CalendarClock },
                    { key: "more", label: "More", srOnly: true, className: "w-0 p-0" },
                  ]}
                >
                  {list.map((r) => {
                    const unacked = r.inspection_measurements.filter((m) => m.result === "fail" && !m.acknowledged_at).length;
                    const pendingFirst = r.type === "first_run" && !r.approved_at;
                    return (
                      <Row key={r.id} className={pendingFirst ? "bg-chip-yellow-bg/35" : undefined}>
                        <Cell primary>
                          <Link href={`/turning/inspection/${r.id}`} className="inline-flex min-h-11 items-center underline decoration-border-strong underline-offset-4 hover:decoration-accent md:min-h-0">
                            {r.work_orders?.number} · piece {r.piece_number}
                          </Link>
                        </Cell>
                        <Cell label="Type"><Chip size="sm" tone={r.type === "first_run" ? "teal" : "gray"}>{r.type === "first_run" ? "First run" : "Tight tol."}</Chip></Cell>
                        <Cell label="Result">
                          <span className="inline-flex flex-wrap justify-end gap-1">
                            <ResultPill result={r.result} />
                            {unacked ? <Chip size="sm" tone="red" dot>{unacked} to acknowledge</Chip> : null}
                          </span>
                        </Cell>
                        <Cell label="Approval">
                          {r.type === "first_run" ? (r.approved_at ? <Chip size="sm" tone="green" dot>Approved</Chip> : <Chip size="sm" tone="yellow" dot>Awaiting approval</Chip>) : <span className="text-subtle">—</span>}
                        </Cell>
                        <Cell label="Machine" more>{r.machines?.name ?? "—"}</Cell>
                        <Cell label="Inspector" more><PersonChip name={r.profiles?.full_name} /></Cell>
                        <Cell label="When" className="whitespace-nowrap text-muted tabular">{fmt.format(new Date(r.inspected_at))}</Cell>
                        <MoreCell />
                      </Row>
                    );
                  })}
                </DataTable>
              </TableGroup>
            );
          });
        })()
      )}
    </div>
  );
}
