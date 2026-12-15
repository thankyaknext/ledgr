import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, CalendarDays, CalendarRange, LogIn, LogOut, Timer, MapPin, CircleDot, MessageSquareText } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/workspace/page-header";
import { DataTable, Row, Cell, RowGroup, MoreCell, type Column } from "@/components/workspace/data-table";
import { CalcFooter, SectionHeading } from "@/components/workspace/section";
import { StatusChip } from "@/components/workspace/chip";
import { CORRECTION_STATUS } from "@/lib/chips";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { addDays, dailyTotals, entryMinutes, formatMinutes, localDay, weekStart, zonedDayStartIso } from "@/lib/time/duration";
import { getMyEntries } from "@/features/time-clock/queries";
import { TimeStatusBadge } from "@/features/time-clock/components/status-badge";
import { CorrectionRequestButton } from "@/features/time-clock/components/correction-request";

export const metadata = { title: "My timesheet" };

export default async function TimesheetPage({ searchParams }: { searchParams: Promise<{ week?: string }> }) {
  const ctx = await requireSession();
  const tz = ctx.settings.timezone;
  const sp = await searchParams;
  const today = localDay(new Date().toISOString(), tz);
  const start = weekStart(/^\d{4}-\d{2}-\d{2}$/.test(sp.week ?? "") ? sp.week! : today, ctx.settings.week_starts_on);
  const end = addDays(start, 7);
  const entries = await getMyEntries(ctx, zonedDayStartIso(start, tz), zonedDayStartIso(end, tz));
  const totals = dailyTotals(entries, tz);
  const weekTotal = [...totals.values()].reduce((a, b) => a + b, 0);
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const dayFmt = new Intl.DateTimeFormat("en-CA", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
  const timeFmt = new Intl.DateTimeFormat("en-CA", { hour: "numeric", minute: "2-digit", timeZone: tz });
  const { data: requests } = await ctx.supabase
    .from("time_correction_requests")
    .select("id, status, reason, requested_clock_in, created_at")
    .eq("user_id", ctx.userId)
    .order("created_at", { ascending: false })
    .limit(5);

  const byDay = new Map<string, typeof entries>();
  for (const e of entries) {
    const d = localDay(e.clock_in_at, tz);
    byDay.set(d, [...(byDay.get(d) ?? []), e]);
  }
  const columns: Column[] = [
    { key: "in", label: "In", icon: LogIn },
    { key: "out", label: "Out", icon: LogOut },
    { key: "hours", label: "Hours", icon: Timer, className: "text-right" },
    { key: "site", label: "Site", icon: MapPin },
    { key: "status", label: "Status", icon: CircleDot },
    { key: "actions", label: "Actions", srOnly: true, className: "w-0" },
    { key: "more", label: "More", srOnly: true, className: "w-0 p-0" },
  ];

  return (
    <div>
      <PageHeader
        icon={CalendarRange}
        title="My timesheet"
        description={`Week of ${dayFmt.format(new Date(`${start}T12:00:00Z`))}`}
        actions={
          <>
            <Button asChild variant="secondary" size="icon" aria-label="Previous week">
              <Link href={`/timesheet?week=${addDays(start, -7)}`}><ChevronLeft /></Link>
            </Button>
            <Button asChild variant="secondary" size="icon" aria-label="Next week">
              <Link href={`/timesheet?week=${addDays(start, 7)}`}><ChevronRight /></Link>
            </Button>
            <Button asChild variant="secondary">
              <a href={`/api/export/timesheets?from=${start}&to=${addDays(start, 6)}&mine=1`}><Download /> CSV</a>
            </Button>
            <CorrectionRequestButton timezone={tz} />
          </>
        }
      />

      <ol className="mb-8 grid grid-cols-7 gap-1.5" aria-label="Daily totals">
        {days.map((d) => {
          const min = totals.get(d) ?? 0;
          return (
            <li key={d} className={cn("rounded-md border px-1 py-2 text-center", d === today ? "border-chip-teal-bd bg-chip-teal-bg text-chip-teal-fg" : min ? "border-border" : "border-dashed border-border")}>
              <div className={cn("smallcaps text-2xs", d === today ? "" : "text-subtle")}>{dayFmt.format(new Date(`${d}T12:00:00Z`)).split(",")[0]}</div>
              <div className="mt-0.5 text-sm font-semibold tabular">{min ? (min / 60).toFixed(1) : "–"}</div>
            </li>
          );
        })}
      </ol>

      {entries.length === 0 ? (
        <EmptyState icon={CalendarDays} title="No time this week" description="Entries appear here after you clock in." action={<Button asChild><Link href="/clock">Go to clock</Link></Button>} />
      ) : (
        <DataTable
          bodies
          bordered
          caption="Time entries this week, grouped by day"
          columns={columns}
          minWidth={640}
          footer={<CalcFooter items={[{ label: "Week total", value: formatMinutes(weekTotal) }, { label: "Today", value: formatMinutes(totals.get(today) ?? 0) }, { label: "Days worked", value: [...totals.values()].filter((m) => m > 0).length }, { label: "Entries", value: entries.length }]} />}
        >
          {[...byDay.entries()].map(([d, list]) => (
            <RowGroup key={d} title={dayFmt.format(new Date(`${d}T12:00:00Z`))} icon={CalendarDays} count={list.length} colSpan={columns.length} footer={[{ label: "Total", value: formatMinutes(totals.get(d) ?? 0) }]}>
              {list.map((e) => (
                <Row key={e.id}>
                  <Cell label="In" className="tabular">{timeFmt.format(new Date(e.clock_in_at))}</Cell>
                  <Cell label="Out" className="tabular">{e.clock_out_at ? timeFmt.format(new Date(e.clock_out_at)) : "—"}</Cell>
                  <Cell label="Hours" className="text-right font-semibold tabular">{formatMinutes(entryMinutes(e))}</Cell>
                  <Cell label="Site" more>{e.sites?.name ?? "—"}</Cell>
                  <Cell label="Status"><TimeStatusBadge status={e.status} /></Cell>
                  <Cell className="text-right">
                    <CorrectionRequestButton timezone={tz} entry={{ id: e.id, clockIn: e.clock_in_at, clockOut: e.clock_out_at }} compact />
                  </Cell>
                  <MoreCell />
                </Row>
              ))}
            </RowGroup>
          ))}
        </DataTable>
      )}

      {requests && requests.length > 0 ? (
        <section className="mt-10" aria-labelledby="my-requests">
          <SectionHeading id="my-requests" title="My correction requests" icon={MessageSquareText} count={requests.length} />
          <ul className="divide-y divide-border border-y border-border">
            {requests.map((r) => (
              <li key={r.id} className="flex min-h-11 items-center justify-between gap-3 px-1 py-2 text-sm">
                <span className="min-w-0 truncate">{r.reason}</span>
                <StatusChip spec={CORRECTION_STATUS[r.status]} size="sm" />
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
