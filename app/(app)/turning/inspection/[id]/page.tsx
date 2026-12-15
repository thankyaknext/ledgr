import { Ruler } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireDepartment } from "@/lib/auth/department";
import { atLeast } from "@/lib/auth/roles";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { FormAlert } from "@/components/ui/form-alert";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import { ResultPill } from "@/features/turning/components/inspection-form";
import { AckButton, ApproveButton } from "@/features/turning/components/inspection-review";

export default async function InspectionRecordPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireDepartment("turning");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: r } = await ctx.supabase
    .from("inspection_records")
    .select("*, work_orders:work_orders!inspection_records_organization_id_work_order_id_fkey(number), parts:parts!inspection_records_organization_id_part_id_fkey(id, part_number, name), machines:machines!inspection_records_organization_id_machine_id_fkey(name), tools:tools!inspection_records_organization_id_tool_id_fkey(station, description), setups:setups!inspection_records_organization_id_setup_id_fkey(id, operation, version), inspector:profiles!inspection_records_inspected_by_fkey(full_name), inspection_measurements(*, inspection_characteristics(name, balloon, sort_order))")
    .eq("id", id)
    .eq("organization_id", ctx.org.id)
    .maybeSingle();
  if (!r) notFound();
  const supervisor = atLeast(ctx.role, "supervisor") && ctx.myDepartments.includes("turning");
  const ms = [...r.inspection_measurements].sort((a, b) => (a.inspection_characteristics?.sort_order ?? 0) - (b.inspection_characteristics?.sort_order ?? 0));
  const unacked = ms.filter((m) => m.result === "fail" && !m.acknowledged_at);
  const fmt = new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeStyle: "short", timeZone: ctx.settings.timezone });

  return (
    <div>
      <PageHeader icon={Ruler} tone="blue"
        eyebrow={<Link href="/turning/inspection" className="hover:underline">Inspection</Link>}
        title={<span className="flex flex-wrap items-center gap-2">{r.parts?.part_number} · piece {r.piece_number} <ResultPill result={r.result} /></span>}
        description={`${r.type === "first_run" ? "First run" : "Tight-tolerance check"} · ${r.work_orders?.number} · ${r.machines?.name ?? "—"}${r.setups ? ` · ${r.setups.operation} v${r.setups.version}` : ""} · ${r.inspector?.full_name} · ${fmt.format(new Date(r.inspected_at))}`}
        actions={r.type === "first_run" && !r.approved_at && supervisor ? <ApproveButton id={r.id} disabled={unacked.length > 0} /> : null}
      />
      {r.type === "first_run" ? (
        r.approved_at ? (
          <FormAlert tone="success" className="mb-4">First run approved {fmt.format(new Date(r.approved_at))}.</FormAlert>
        ) : (
          <FormAlert tone="warning" className="mb-4">
            Waiting for supervisor approval.{unacked.length ? " Every out-of-tolerance value must be acknowledged first." : ""}
          </FormAlert>
        )
      ) : null}
      <TableWrap>
        <Table>
          <THead>
            <tr><TH>Characteristic</TH><TH className="text-right">Nominal</TH><TH className="text-right">Limits</TH><TH className="text-right">Measured</TH><TH className="text-right">Deviation</TH><TH>Result</TH><TH>Instrument</TH><TH /></tr>
          </THead>
          <tbody>
            {ms.map((m) => (
              <TR key={m.id}>
                <TD>
                  <div className="font-medium">{m.inspection_characteristics?.balloon ? `${m.inspection_characteristics.balloon}. ` : ""}{m.inspection_characteristics?.name}</div>
                  {m.note ? <div className="text-xs text-muted">{m.note}</div> : null}
                </TD>
                <TD className="text-right tabular">{Number(m.nominal).toFixed(4)}</TD>
                <TD className="whitespace-nowrap text-right tabular text-muted">{Number(m.lower_limit).toFixed(4)}–{Number(m.upper_limit).toFixed(4)}</TD>
                <TD className="text-right font-semibold tabular">{Number(m.measured).toFixed(4)}</TD>
                <TD className="text-right tabular">{Number(m.deviation) >= 0 ? "+" : ""}{Number(m.deviation).toFixed(4)}</TD>
                <TD>{m.result ? <ResultPill result={m.result} /> : null}</TD>
                <TD className="text-muted">{m.instrument}</TD>
                <TD className="text-right">
                  {m.result === "fail" ? (m.acknowledged_at ? <Badge tone="success">Acknowledged</Badge> : supervisor ? <AckButton id={m.id} /> : <Badge tone="danger">Needs supervisor</Badge>) : null}
                </TD>
              </TR>
            ))}
          </tbody>
        </Table>
      </TableWrap>
      {r.notes ? <p className="mt-4 rounded-md bg-surface p-3 text-sm">{r.notes}</p> : null}
      <div className="mt-4 text-sm">
        <Link className="font-medium text-accent hover:underline" href={`/turning/inspection/trend?pn=${encodeURIComponent(r.parts?.part_number ?? "")}`}>View trends for {r.parts?.part_number}</Link>
      </div>
    </div>
  );
}
