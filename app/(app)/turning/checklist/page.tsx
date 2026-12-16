import Link from "next/link";
import { ChevronLeft, ChevronRight, ClipboardCheck, LayoutGrid, Sheet, TriangleAlert, Disc3, UserPen, StickyNote } from "lucide-react";
import { requireDepartment } from "@/lib/auth/department";
import { DepartmentHeader } from "@/features/workspace/department-header";
import { CalcFooter, SectionHeading } from "@/components/workspace/section";
import { PhoneFold } from "@/components/workspace/phone-fold";
import { DataTable, Row, Cell, MoreCell } from "@/components/workspace/data-table";
import { StatusChip } from "@/components/workspace/chip";
import { CHECKLIST_STATE } from "@/lib/chips";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { machinesFor } from "@/features/production/queries";
import { LATHE_CHECKS } from "@/features/turning/checklist";
import { checksForDay, today } from "@/features/turning/checklist-queries";
import { CheckCell } from "@/features/turning/components/check-cell";
import { ClearCheckButton } from "@/features/turning/components/clear-check-button";
import { LatheBoard } from "@/features/turning/components/lathe-board";
import { atLeast } from "@/lib/auth/roles";
import { addDays } from "@/lib/time/duration";

export const metadata = { title: "Daily checklist" };

export default async function ChecklistPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const ctx = await requireDepartment("turning");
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
      <DepartmentHeader
        department="turning"
        active="checklist"
        bullets={[
          { label: "Daily checklist", href: "#today-h", text: "tap a lathe's circle before running it. A reported problem blocks the lathe until a supervisor clears it." },
          { label: "Status", text: "Available, Crashed or Down for maintenance. Only a supervisor can set a lathe back to Available." },
        ]}
      />

      <section aria-labelledby="today-h" className="mb-12">
        <SectionHeading id="today-h" title="Lathes today" icon={LayoutGrid} count={machines.length} />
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
          <div className="mt-8">
            <SectionHeading level={3} title="Checklist problems waiting for you" icon={TriangleAlert} count={blockedChecks.length} />
            <ul className="grid gap-3 sm:grid-cols-2">
              {blockedChecks.map(({ m, c }) => (
                <li key={m.id} className="rounded-lg border border-chip-red-bd bg-chip-red-bg/40 p-4 text-sm">
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="font-semibold">{m.name}</span>
                    <StatusChip spec={CHECKLIST_STATE.blocked} size="sm" />
                  </div>
                  <p className="mb-3">{c.notes} <span className="text-muted">({c.checkedBy}, {time.format(new Date(c.checkedAt))})</span></p>
                  <ClearCheckButton checkId={c.id} machineName={m.name} problem={c.notes} />
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="sheet-h">
        <SectionHeading
          id="sheet-h"
          title={`Daily sheet · ${dayLabel}`}
          icon={Sheet}
          actions={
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
          }
        />
        <PhoneFold
          id="daily-sheet"
          defaultOpen={day !== todayStr}
          showLabel={`Show the daily sheet · ${machines.filter((m) => sheet.has(m.id)).length} of ${machines.length} checked`}
          hideLabel="Hide the daily sheet"
        >
        <DataTable
          caption={`Daily lathe checks for ${dayLabel}`}
          minWidth={960}
          columns={[
            { key: "lathe", label: "Lathe", icon: Disc3 },
            ...LATHE_CHECKS.map((c) => ({ key: c.key, label: c.label, className: "text-center" })),
            { key: "by", label: "Signed by", icon: UserPen },
            { key: "notes", label: "Notes", icon: StickyNote },
          ]}
          footer={<CalcFooter items={[{ label: "Checked", value: `${machines.filter((m) => sheet.has(m.id)).length}/${machines.length}` }, { label: "Problems", value: machines.filter((m) => sheet.get(m.id)?.items.some((i) => i.status === "issue")).length }]} />}
        >
          {machines.map((m) => {
            const c = sheet.get(m.id);
            const by = new Map((c?.items ?? []).map((i) => [i.key, i.status]));
            return (
              <Row key={m.id}>
                <Cell primary className="whitespace-nowrap">{m.name}</Cell>
                {LATHE_CHECKS.map((k) => <Cell key={k.key} label={k.label} more className="text-center"><CheckCell status={by.get(k.key)} /></Cell>)}
                <Cell label="Signed by" className="whitespace-nowrap">
                  <span className="flex flex-col items-end gap-1 md:items-start">
                    {c ? <span>{c.checkedBy}, {time.format(new Date(c.checkedAt))}</span> : <StatusChip spec={CHECKLIST_STATE.not_done} size="sm" />}
                    {c?.blocked ? <StatusChip spec={{ tone: "red", label: "Blocked, not cleared" }} size="sm" /> : null}
                    {c?.clearedAt ? <span className="text-xs text-muted">Cleared by {c.clearedBy}</span> : null}
                  </span>
                </Cell>
                <Cell label="Notes" className="min-w-40 text-muted">{[c?.notes, c?.clearNote ? `Cleared: ${c.clearNote}` : null].filter(Boolean).join(" · ")}</Cell>
                <MoreCell />
              </Row>
            );
          })}
        </DataTable>
        </PhoneFold>
      </section>
    </div>
  );
}
