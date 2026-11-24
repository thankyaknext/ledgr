import Link from "next/link";
import { Plus, Search, Settings2 } from "lucide-react";
import { requireDepartment } from "@/lib/auth/department";
import { PageHeader } from "@/components/ui/page-header";
import { LinkTabs } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { inputClass } from "@/components/ui/input";
import { getDepartmentModule } from "@/features/registry";
import { cn } from "@/lib/utils";

export const metadata = { title: "Setups" };

export default async function SetupsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const ctx = await requireDepartment("turning");
  const mod = getDepartmentModule("turning")!;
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
      <PageHeader title="Turning" description="Setups are saved per part number, so the next job can reuse the last one." actions={<Button asChild><Link href="/turning/setups/new"><Plus /> Start setup</Link></Button>} />
      <LinkTabs items={mod.sections} active="setups" />
      <form className="relative mb-4" role="search">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input name="q" defaultValue={q} placeholder="Search by part number" aria-label="Search setups by part number" className={cn(inputClass, "pl-9")} />
      </form>
      {!setups?.length ? (
        <EmptyState icon={Settings2} title={q ? "No setups for that part" : "No setups yet"} description="Record a setup once; reuse it in one tap next time." action={<Button asChild><Link href="/turning/setups/new">Start setup</Link></Button>} />
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {setups.map((s) => {
            const mins = s.started_at && s.ended_at ? Math.round((Date.parse(s.ended_at) - Date.parse(s.started_at)) / 60000) : null;
            return (
              <li key={s.id}>
                <Link href={`/turning/setups/${s.id}`} className="flex flex-col gap-1 px-4 py-3 hover:bg-surface sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{s.part_number}</span>
                      <span className="text-sm text-muted">{s.operation} v{s.version}</span>
                      {s.status === "draft" ? <Badge tone="warning">Draft</Badge> : <Badge tone="success">Final</Badge>}
                      {s.cloned_from_id ? <Badge tone="outline">Reused</Badge> : null}
                    </div>
                    <div className="truncate text-sm text-muted">
                      {s.parts?.name} · {s.work_orders?.number} · {s.machines?.name ?? "—"} · {s.profiles?.full_name}
                    </div>
                  </div>
                  <div className="text-sm text-muted sm:text-right">
                    <div>{s.setup_date}</div>
                    <div>{s.program_name ? `${s.program_name}${s.program_revision ? ` rev ${s.program_revision}` : ""}` : ""}{mins !== null ? ` · ${mins} min` : ""}</div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
