import Link from "next/link";
import { LineChart } from "lucide-react";
import { requireDepartment } from "@/lib/auth/department";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import { TrendChart, type TrendPoint } from "@/features/turning/components/trend-chart";
import { ResultPill } from "@/features/turning/components/inspection-form";
import { formatTol } from "@/lib/tolerance";
import { cn } from "@/lib/utils";

export const metadata = { title: "Inspection trends" };

export default async function TrendPage({ searchParams }: { searchParams: Promise<{ pn?: string; char?: string }> }) {
  const ctx = await requireDepartment("turning");
  const sp = await searchParams;
  const pn = (sp.pn ?? "").slice(0, 60);
  const { data: chars } = await ctx.supabase.from("inspection_characteristics").select("*").eq("organization_id", ctx.org.id).eq("part_number", pn).order("sort_order");
  const selected = (chars ?? []).find((c) => c.id === sp.char) ?? (chars ?? []).find((c) => c.is_tight_tolerance) ?? chars?.[0];
  const { data: ms } = selected
    ? await ctx.supabase
        .from("inspection_measurements")
        .select("id, measured, result, inspection_records!inner(inspected_at, piece_number, deleted_at, work_orders:work_orders!inspection_records_organization_id_work_order_id_fkey(number), profiles:profiles!inspection_records_inspected_by_fkey(full_name))")
        .eq("characteristic_id", selected.id)
        .is("inspection_records.deleted_at", null)
        .limit(500)
    : { data: [] };
  const dfmt = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", timeZone: ctx.settings.timezone });
  const points: TrendPoint[] = (ms ?? [])
    .map((m) => ({
      at: m.inspection_records.inspected_at,
      label: dfmt.format(new Date(m.inspection_records.inspected_at)),
      piece: m.inspection_records.piece_number,
      measured: Number(m.measured),
      result: m.result ?? "pass",
      by: `${m.inspection_records.profiles?.full_name ?? ""} · ${m.inspection_records.work_orders?.number ?? ""}`,
    }))
    .sort((a, b) => a.at.localeCompare(b.at));
  const spec = selected ? { nominal: Number(selected.nominal), lowerTol: Number(selected.lower_tol), upperTol: Number(selected.upper_tol) } : null;

  return (
    <div>
      <PageHeader icon={LineChart} tone="blue" eyebrow={<Link href="/turning/inspection" className="hover:underline">Inspection</Link>} title={`Trends · ${pn || "choose a part"}`} description="Watch drift toward a limit before parts go out of spec." />
      {!chars?.length ? (
        <EmptyState icon={LineChart} title="No inspection plan for this part" description="Pick a part number from the Inspection page." />
      ) : (
        <>
          <nav className="mb-4 flex flex-wrap gap-1.5" aria-label="Characteristics">
            {chars.map((c) => (
              <Link
                key={c.id}
                href={`/turning/inspection/trend?pn=${encodeURIComponent(pn)}&char=${c.id}`}
                aria-current={c.id === selected?.id ? "page" : undefined}
                className={cn("rounded-md border px-2.5 py-1.5 text-sm", c.id === selected?.id ? "border-accent bg-accent-soft font-medium text-accent" : "border-border hover:bg-surface")}
              >
                {c.balloon ? `${c.balloon}. ` : ""}{c.name}
              </Link>
            ))}
          </nav>
          {selected && spec ? (
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>{selected.name}</CardTitle>
                  <p className="text-sm text-muted tabular">{spec.nominal.toFixed(4)} {formatTol(spec)} in · {points.length} measurements</p>
                </div>
              </CardHeader>
              <CardContent>
                {points.length < 2 ? (
                  <p className="py-10 text-center text-sm text-muted">At least two measurements are needed to draw a trend.</p>
                ) : (
                  <TrendChart points={points} nominal={spec.nominal} lower={spec.nominal + spec.lowerTol} upper={spec.nominal + spec.upperTol} title={selected.name} />
                )}
              </CardContent>
            </Card>
          ) : null}
          {points.length ? (
            <details className="mt-4">
              <summary className="cursor-pointer text-sm font-medium text-accent">Show as table</summary>
              <TableWrap className="mt-2">
                <Table>
                  <THead><tr><TH>Date</TH><TH>Piece</TH><TH className="text-right">Measured</TH><TH>Result</TH><TH>By</TH></tr></THead>
                  <tbody>
                    {[...points].reverse().map((p, i) => (
                      <TR key={i}><TD>{p.label}</TD><TD className="tabular">{p.piece}</TD><TD className="text-right tabular">{p.measured.toFixed(4)}</TD><TD><ResultPill result={p.result} /></TD><TD className="text-muted">{p.by}</TD></TR>
                    ))}
                  </tbody>
                </Table>
              </TableWrap>
            </details>
          ) : null}
        </>
      )}
    </div>
  );
}
