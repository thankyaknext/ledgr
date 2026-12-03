import Link from "next/link";
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck } from "lucide-react";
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
import { atLeast } from "@/lib/auth/roles";
import { addDays } from "@/lib/time/duration";
import { cn } from "@/lib/utils";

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
  const done = machines.filter((m) => todays.has(m.id)).length;
  const blocked = machines.filter((m) => todays.get(m.id)?.blocked).length;
  const supervisor = atLeast(ctx.role, "supervisor");

  return (
    <div>
      <PageHeader title="Turning" description="Check each lathe before running it. Pieces can't be logged on a lathe until today's checklist is signed." />
      <LinkTabs items={mod.sections} active="checklist" />

      <section aria-labelledby="today-h" className="mb-10">
        <h2 id="today-h" className="mb-3 text-sm font-semibold">Today <span className="font-normal text-muted">· {done} of {machines.length} checked{blocked ? ` · ${blocked} blocked` : ""}</span></h2>
        {machines.length === 0 ? (
          <EmptyState icon={ClipboardCheck} title="No lathes" description="An admin adds machines under Admin → Machines." />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {machines.map((m) => {
              const c = todays.get(m.id);
              return (
                <li key={m.id} className={cn("flex flex-col gap-3 rounded-lg border p-4", c ? (c.blocked ? "border-danger/50 bg-danger-soft/40" : c.hasIssue ? "border-warning/40" : "border-success/40") : "border-border")}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold">{m.name}</div>
                      {m.status === "down" ? <div className="text-xs text-danger">Marked down</div> : null}
                    </div>
                    {c ? (
                      c.blocked ? (
                        <span className="flex items-center gap-1 text-sm font-semibold text-danger"><AlertTriangle className="size-5" aria-hidden /> Blocked</span>
                      ) : c.hasIssue ? (
                        <AlertTriangle className="size-5 text-warning" aria-label="Problem cleared" />
                      ) : (
                        <CheckCircle2 className="size-5 text-success" aria-label="Checked" />
                      )
                    ) : null}
                  </div>
                  {c ? (
                    <>
                      <Link href={`/turning/checklist/${m.id}`} className="text-sm hover:underline">
                        Signed by <strong>{c.checkedBy}</strong> at {time.format(new Date(c.checkedAt))}
                        {c.hasIssue ? <span className={cn("block", c.blocked ? "text-danger" : "text-muted")}>Problem reported: {c.notes}</span> : null}
                        {c.clearedAt ? <span className="block text-muted">Cleared by {c.clearedBy} at {time.format(new Date(c.clearedAt))}: {c.clearNote}</span> : null}
                      </Link>
                      {c.blocked ? (
                        supervisor ? <ClearCheckButton checkId={c.id} machineName={m.name} problem={c.notes} /> : <p className="text-sm text-danger">Can&apos;t run until a supervisor clears it.</p>
                      ) : null}
                    </>
                  ) : (
                    <Button asChild size="lg">
                      <Link href={`/turning/checklist/${m.id}`}>Start checklist</Link>
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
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
