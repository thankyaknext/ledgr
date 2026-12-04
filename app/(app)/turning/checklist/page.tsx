import Link from "next/link";
import { ChevronLeft, ChevronRight, ClipboardCheck } from "lucide-react";
import { requireDepartment } from "@/lib/auth/department";
import { PageHeader } from "@/components/ui/page-header";
import { LinkTabs } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import { getDepartmentModule } from "@/features/registry";
import { machinesFor } from "@/features/production/queries";
import { LATHE_CHECKS } from "@/features/turning/checklist";
import { checksForDay, today } from "@/features/turning/checklist-queries";
import { CheckCell } from "@/features/turning/components/check-cell";
import { ClearCheckButton } from "@/features/turning/components/clear-check-button";
import { LatheBoard } from "@/features/turning/components/lathe-board";
import { atLeast } from "@/lib/auth/roles";
import { CHECKLIST_ONLY } from "@/lib/features";
import { addDays } from "@/lib/time/duration";

export const metadata = { title: "Daily checklist" };

export default async function ChecklistPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const ctx = await requireDepartment("turning");
  const mod = getDepartmentModule("turning")!;
  const todayStr = today(ctx);
  const sp = await searchParams;
  const day = /^\d{4}-\d{2}-\d{2}$/.test(sp.date ?? "") && sp.date! <= todayStr ? sp.date! : todayStr;
  const [machines, todays, sheet] = await Promise.all([machinesFor(ctx, "turning"), checksForDay(ctx, todayStr), checksForDay(ctx, day)]);
  const time = new Intl.DateTimeFormat("en-CA", { hour: "numeric", minute: "2-digit", timeZone: ctx.settings.timezone });
  const dayLabel = new Intl.DateTimeFormat("en-CA", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));
  const supervisor = atLeast(ctx.role, "supervisor");
  const blockedChecks = machines.flatMap((m) => {
    const c = todays.get(m.id);
    return c?.blocked ? [{ m, c }] : [];
  });

  return (
    <div>
      <PageHeader title="Turning" description={CHECKLIST_ONLY ? "Tap a lathe's circle to do its daily checklist before running it." : "Tap a lathe's circle to do its daily checklist. Pieces can only be logged on an available lathe with today's checklist signed."} />
      <LinkTabs items={mod.sections} active="checklist" />

      <section aria-labelledby="today-h" className="mb-10">
        <h2 id="today-h" className="mb-3 text-sm font-semibold">Lathes today</h2>
        {machines.length === 0 ? (
          <EmptyState icon={ClipboardCheck} title="No lathes" description="An admin adds machines under Admin → Machines." />
        ) : (
          <LatheBoard
            isSupervisor={supervisor}
            timezone={ctx.settings.timezone}
            machines={machines.map((m) => {
              const c = todays.get(m.id);
              return {
                id: m.id,
                name: m.name,
                model: m.machine_type,
                status: m.status,
                statusNote: m.status_note,
                statusChangedBy: m.changer?.full_name ?? null,
                statusChangedAt: m.status_changed_at,
                check: c ? { done: true, blocked: c.blocked, checkedBy: c.checkedBy, checkedAt: c.checkedAt } : null,
              };
            })}
          />
        )}
        {supervisor && blockedChecks.length > 0 ? (
          <div className="mt-6">
            <h3 className="mb-2 text-sm font-semibold text-danger">Checklist problems waiting for you</h3>
            <ul className="grid gap-3 sm:grid-cols-2">
              {blockedChecks.map(({ m, c }) => (
                <li key={m.id} className="rounded-lg border border-danger/40 bg-danger-soft/40 p-4 text-sm">
                  <div className="mb-1 font-semibold">{m.name}</div>
                  <p className="mb-3">{c.notes} <span className="text-muted">({c.checkedBy}, {time.format(new Date(c.checkedAt))})</span></p>
                  <ClearCheckButton checkId={c.id} machineName={m.name} problem={c.notes} />
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="sheet-h">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="sheet-h" className="text-sm font-semibold">Daily sheet · {dayLabel}</h2>
          <div className="flex gap-2">
            <Button asChild variant="secondary" size="icon-sm" aria-label="Previous day">
              <Link href={`/turning/checklist?date=${addDays(day, -1)}`}><ChevronLeft /></Link>
            </Button>
            {day < todayStr ? (
              <Button asChild variant="secondary" size="icon-sm" aria-label="Next day">
                <Link href={`/turning/checklist?date=${addDays(day, 1)}`}><ChevronRight /></Link>
              </Button>
            ) : null}
          </div>
        </div>
        <TableWrap>
          <Table>
            <THead>
              <tr>
                <TH>Lathe</TH>
                {LATHE_CHECKS.map((c) => <TH key={c.key} className="text-center">{c.label}</TH>)}
                <TH>Signed by</TH>
                <TH>Notes</TH>
              </tr>
            </THead>
            <tbody>
              {machines.map((m) => {
                const c = sheet.get(m.id);
                const by = new Map((c?.items ?? []).map((i) => [i.key, i.status]));
                return (
                  <TR key={m.id}>
                    <TD className="whitespace-nowrap font-medium">{m.name}</TD>
                    {LATHE_CHECKS.map((k) => <TD key={k.key} className="text-center"><CheckCell status={by.get(k.key)} /></TD>)}
                    <TD className="whitespace-nowrap">
                      {c ? `${c.checkedBy}, ${time.format(new Date(c.checkedAt))}` : <span className="text-danger">Not checked</span>}
                      {c?.blocked ? <span className="block text-xs font-medium text-danger">Blocked, not cleared</span> : null}
                      {c?.clearedAt ? <span className="block text-xs text-muted">Cleared by {c.clearedBy}</span> : null}
                    </TD>
                    <TD className="min-w-40 text-muted">{[c?.notes, c?.clearNote ? `Cleared: ${c.clearNote}` : null].filter(Boolean).join(" · ")}</TD>
                  </TR>
                );
              })}
            </tbody>
          </Table>
        </TableWrap>
      </section>
    </div>
  );
}
