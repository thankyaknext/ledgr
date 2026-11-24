import type { SessionContext } from "@/lib/auth/session";
import { atLeast } from "@/lib/auth/roles";
import { LinkTabs } from "@/components/ui/tabs";
import { PageHeader } from "@/components/ui/page-header";
import { getDepartmentModule } from "@/features/registry";
import { listProductionLogs, machinesFor, orgPeople, parseLogFilters } from "./queries";
import { LogTable } from "./components/log-table";
import { LogFilters } from "./components/log-filters";
import type { JobOption } from "./queries";

export async function DepartmentHistoryPage({ ctx, department, activeTab, searchParams, showStock = false }: {
  ctx: SessionContext;
  department: string;
  activeTab: string;
  searchParams: Record<string, string | string[] | undefined>;
  showStock?: boolean;
}) {
  const mod = getDepartmentModule(department)!;
  const filters = parseLogFilters(searchParams);
  const [rows, machines, people] = await Promise.all([
    listProductionLogs(ctx, department, filters),
    machinesFor(ctx, department),
    atLeast(ctx.role, "supervisor") ? orgPeople(ctx) : Promise.resolve(null),
  ]);
  let selectedJob: JobOption | null = null;
  if (filters.partId) {
    const { data: p } = await ctx.supabase
      .from("parts")
      .select("id, part_number, name, quantity, work_orders!inner(id, number, customer, quantity_ordered)")
      .eq("id", filters.partId)
      .maybeSingle();
    if (p) {
      selectedJob = { partId: p.id, workOrderId: p.work_orders.id, workOrderNumber: p.work_orders.number, partNumber: p.part_number, partName: p.name, customer: p.work_orders.customer, quantity: p.quantity ?? p.work_orders.quantity_ordered };
    }
  }
  return (
    <div>
      <PageHeader title={mod.name} description={`${mod.name} history`} />
      <LinkTabs items={mod.sections.map((s) => ({ key: s.key, label: s.label, href: s.href }))} active={activeTab} />
      <LogFilters machines={machines} people={people} selectedJob={selectedJob} exportHref="/api/export/production" department={department} />
      <LogTable ctx={ctx} rows={rows} showStock={showStock} />
    </div>
  );
}
