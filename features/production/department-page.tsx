import type { SessionContext } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LinkTabs } from "@/components/ui/tabs";
import { PageHeader } from "@/components/ui/page-header";
import { getDepartmentModule } from "@/features/registry";
import { lastEntry, machinesFor, recentJobs, todayLogs } from "@/features/production/queries";
import { ProductionLogForm } from "@/features/production/components/production-log-form";
import { LogTable } from "@/features/production/components/log-table";
import { checksForDay, today as orgToday } from "@/features/turning/checklist-queries";

/**
 * Generic "log pieces" page used by every department module. Departments opt
 * into extra fields (cut dimensions, setup) through flags, so new modules get
 * piece logging with zero new code.
 */
export async function DepartmentLogPage({
  ctx,
  department,
  activeTab,
  withCut = false,
  withSetup = false,
  intro,
}: {
  ctx: SessionContext;
  department: string;
  activeTab: string;
  withCut?: boolean;
  withSetup?: boolean;
  intro?: React.ReactNode;
}) {
  const mod = getDepartmentModule(department)!;
  const requiresCheck = department === "turning";
  const [machines, recent, last, today, checks] = await Promise.all([
    machinesFor(ctx, department),
    recentJobs(ctx, department),
    lastEntry(ctx, department),
    todayLogs(ctx, department),
    requiresCheck ? checksForDay(ctx, orgToday(ctx)) : Promise.resolve(null),
  ]);
  return (
    <div>
      <PageHeader title={mod.name} description={mod.description} />
      <LinkTabs items={mod.sections.map((s) => ({ key: s.key, label: s.label, href: s.href }))} active={activeTab} />
      {intro}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader><CardTitle>{withCut ? "Log a cut" : "Log pieces"}</CardTitle></CardHeader>
          <CardContent>
            <ProductionLogForm department={department} machines={machines} recent={recent} last={last} withCut={withCut} withSetup={withSetup} checkedMachineIds={checks ? [...checks.values()].filter((c) => !c.blocked).map((c) => c.machineId) : undefined} blockedMachineIds={checks ? [...checks.values()].filter((c) => c.blocked).map((c) => c.machineId) : undefined} />
          </CardContent>
        </Card>
        <div>
          <h2 className="mb-3 text-sm font-semibold">
            Your entries today <span className="font-normal text-muted">· {today.reduce((s, r) => s + r.pieces, 0)} pieces</span>
          </h2>
          <LogTable ctx={ctx} rows={today} showStock={withCut} emptyText="Pieces you log today appear here." />
        </div>
      </div>
    </div>
  );
}
