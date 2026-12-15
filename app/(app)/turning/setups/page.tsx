import Link from "next/link";
import { Plus, Search, Settings2, Hash, Disc3, ClipboardList, UserRound, CalendarDays, FileCode2, CircleDot } from "lucide-react";
import { requireDepartment } from "@/lib/auth/department";
import { DepartmentHeader } from "@/features/workspace/department-header";
import { DataTable, Row, Cell, MoreCell } from "@/components/workspace/data-table";
import { StatusChip, Chip, PersonChip } from "@/components/workspace/chip";
import { CalcFooter } from "@/components/workspace/section";
import { SETUP_STATUS } from "@/lib/chips";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { inputClass } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export const metadata = { title: "Setups" };

export default async function SetupsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const ctx = await requireDepartment("turning");
  const q = ((await searchParams).q ?? "").trim().slice(0, 60);
  let query = ctx.supabase
    .from("setups")
    .select("id, part_number, operation, version, status, setup_date, started_at, ended_at, program_name, program_revision, cloned_from_id, machines:machines!setups_organization_id_machine_id_fkey(name), work_orders:work_orders!setups_organization_id_work_order_id_fkey(number), parts:parts!setups_organization_id_part_id_fkey(name), profiles:profiles!setups_set_up_by_fkey(full_name)")
    .eq("organization_id", ctx.org.id)
    .is("deleted_at", null);
  if (q) query = query.ilike("part_number", `%${q.replace(/[%_]/g, "")}%`);
  const { data: setups } = await query.order("created_at", { ascending: false }).limit(100);
  return (
    <div>
      <DepartmentHeader department="turning" active="setups" description="Setups are saved per part number, so the next job can reuse the last one in one tap." actions={<Button asChild><Link href="/turning/setups/new"><Plus /> Start setup</Link></Button>} />
      <form className="relative mb-4" role="search">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input name="q" defaultValue={q} placeholder="Search by part number" aria-label="Search setups by part number" className={cn(inputClass, "pl-9")} />
      </form>
      {!setups?.length ? (
        <EmptyState icon={Settings2} title={q ? "No setups for that part" : "No setups yet"} description="Record a setup once; reuse it in one tap next time." action={<Button asChild><Link href="/turning/setups/new">Start setup</Link></Button>} />
      ) : (
        <DataTable
          caption="Setups"
          minWidth={860}
          columns={[
            { key: "pn", label: "Part number", icon: Hash },
            { key: "status", label: "Status", icon: CircleDot },
            { key: "machine", label: "Machine", icon: Disc3 },
            { key: "wo", label: "Work order", icon: ClipboardList },
            { key: "by", label: "Set up by", icon: UserRound },
            { key: "date", label: "Date", icon: CalendarDays },
            { key: "program", label: "Program", icon: FileCode2 },
            { key: "more", label: "More", srOnly: true, className: "w-0 p-0" },
          ]}
          footer={<CalcFooter items={[{ label: "Count", value: setups.length }, { label: "Final", value: setups.filter((s) => s.status === "final").length }]} />}
        >
          {setups.map((s) => {
            const mins = s.started_at && s.ended_at ? Math.round((Date.parse(s.ended_at) - Date.parse(s.started_at)) / 60000) : null;
            return (
              <Row key={s.id}>
                <Cell primary>
                  <Link href={`/turning/setups/${s.id}`} className="inline-flex min-h-11 items-center gap-2 underline decoration-border-strong underline-offset-4 hover:decoration-accent md:min-h-0">
                    {s.part_number}
                    <span className="text-sm font-normal text-muted no-underline">{s.operation} v{s.version}</span>
                  </Link>
                </Cell>
                <Cell label="Status">
                  <span className="inline-flex flex-wrap justify-end gap-1">
                    <StatusChip spec={SETUP_STATUS[s.status]} size="sm" />
                    {s.cloned_from_id ? <Chip size="sm" tone="gray">Reused</Chip> : null}
                  </span>
                </Cell>
                <Cell label="Machine">{s.machines?.name ?? "—"}</Cell>
                <Cell label="Work order" more>{s.work_orders?.number}{s.parts?.name ? <span className="text-muted"> · {s.parts.name}</span> : null}</Cell>
                <Cell label="Set up by" more><PersonChip name={s.profiles?.full_name} /></Cell>
                <Cell label="Date" className="whitespace-nowrap tabular">{s.setup_date}</Cell>
                <Cell label="Program" more className="whitespace-nowrap text-muted">{s.program_name ? `${s.program_name}${s.program_revision ? ` rev ${s.program_revision}` : ""}` : "—"}{mins !== null ? ` · ${mins} min` : ""}</Cell>
                <MoreCell />
              </Row>
            );
          })}
        </DataTable>
      )}
    </div>
  );
}
