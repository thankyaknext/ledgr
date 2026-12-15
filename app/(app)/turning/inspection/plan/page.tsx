import Link from "next/link";
import { ListChecks } from "lucide-react";
import { requireDepartment } from "@/lib/auth/department";
import { atLeast } from "@/lib/auth/roles";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { NativeSelect } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import { formatTol } from "@/lib/tolerance";
import { CharacteristicDialog } from "@/features/turning/components/plan-editor";

export const metadata = { title: "Inspection plan" };

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ pn?: string }> }) {
  const ctx = await requireDepartment("turning");
  const pn = ((await searchParams).pn ?? "").slice(0, 60);
  const supervisor = atLeast(ctx.role, "supervisor");
  const [{ data: parts }, { data: chars }] = await Promise.all([
    ctx.supabase.from("parts").select("part_number, name").eq("organization_id", ctx.org.id).order("part_number"),
    pn ? ctx.supabase.from("inspection_characteristics").select("*").eq("organization_id", ctx.org.id).eq("part_number", pn).order("sort_order") : Promise.resolve({ data: [] as never[] }),
  ]);
  const options = [...new Map((parts ?? []).map((p) => [p.part_number, p.name])).entries()];
  return (
    <div>
      <PageHeader icon={ListChecks} tone="blue"
        eyebrow={<Link href="/turning/inspection" className="hover:underline">Inspection</Link>}
        title={pn ? `Inspection plan · ${pn}` : "Inspection plan"}
        description="Characteristics to measure for this part number. Plans carry over to every work order for the part."
        actions={supervisor && pn ? <CharacteristicDialog partNumber={pn} nextOrder={(chars?.length ?? 0) + 1} /> : null}
      />
      <form className="mb-6 flex max-w-md gap-2">
        <label htmlFor="pn" className="sr-only">Part number</label>
        <NativeSelect id="pn" name="pn" defaultValue={pn}>
          <option value="">Choose a part number</option>
          {options.map(([p, name]) => <option key={p} value={p}>{p} · {name}</option>)}
        </NativeSelect>
        <Button type="submit" variant="secondary">Open</Button>
      </form>
      {pn && !chars?.length ? (
        <EmptyState icon={ListChecks} title="No characteristics yet" description={supervisor ? "Add each dimension to check, with its nominal and tolerance." : "Ask a supervisor to set up the plan."} />
      ) : null}
      {chars?.length ? (
        <TableWrap>
          <Table>
            <THead><tr><TH>#</TH><TH>Name</TH><TH className="text-right">Nominal</TH><TH>Tolerance</TH><TH>Instrument</TH><TH>Used for</TH><TH /></tr></THead>
            <tbody>
              {chars.map((c) => (
                <TR key={c.id} className={c.active ? "" : "opacity-50"}>
                  <TD className="tabular">{c.balloon}</TD>
                  <TD className="font-medium">{c.name}</TD>
                  <TD className="text-right tabular">{Number(c.nominal).toFixed(4)}</TD>
                  <TD className="tabular">{formatTol({ nominal: Number(c.nominal), lowerTol: Number(c.lower_tol), upperTol: Number(c.upper_tol) })}</TD>
                  <TD>{c.instrument}</TD>
                  <TD className="space-x-1 whitespace-nowrap">
                    {c.is_first_run ? <Badge tone="accent">First run</Badge> : null}
                    {c.is_tight_tolerance ? <Badge>Tight{c.check_every_n ? ` · every ${c.check_every_n}` : ""}</Badge> : null}
                  </TD>
                  <TD className="text-right">
                    {supervisor ? (
                      <CharacteristicDialog
                        partNumber={pn}
                        nextOrder={chars.length + 1}
                        initial={{ id: c.id, part_number: pn, balloon: c.balloon ?? "", name: c.name, nominal: String(Number(c.nominal)), lower_tol: String(Number(c.lower_tol)), upper_tol: String(Number(c.upper_tol)), instrument: c.instrument, is_first_run: c.is_first_run, is_tight_tolerance: c.is_tight_tolerance, check_every_n: c.check_every_n ? String(c.check_every_n) : "", sort_order: String(c.sort_order), active: c.active }}
                      />
                    ) : null}
                  </TD>
                </TR>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      ) : null}
    </div>
  );
}
