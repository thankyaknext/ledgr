import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, CalendarDays } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Stat } from "@/components/ui/stat";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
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

  return (
    <div>
      <PageHeader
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

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="This week" value={formatMinutes(weekTotal)} />
        <Stat label="Today" value={formatMinutes(totals.get(today) ?? 0)} />
        <Stat label="Days worked" value={[...totals.values()].filter((m) => m > 0).length} />
        <Stat label="Entries" value={entries.length} />
      </div>

      <div className="mb-6 grid grid-cols-7 gap-1.5" aria-label="Daily totals">
        {days.map((d) => {
          const min = totals.get(d) ?? 0;
          return (
            <div key={d} className={`rounded-md border px-1.5 py-2 text-center ${d === today ? "border-accent/40 bg-accent-soft" : "border-border"}`}>
              <div className="text-[11px] text-muted">{dayFmt.format(new Date(`${d}T12:00:00Z`)).split(",")[0]}</div>
              <div className="mt-0.5 text-sm font-semibold tabular">{min ? (min / 60).toFixed(1) : "–"}</div>
            </div>
          );
        })}
      </div>

      {entries.length === 0 ? (
        <EmptyState icon={CalendarDays} title="No time this week" description="Entries appear here after you clock in." action={<Button asChild><Link href="/clock">Go to clock</Link></Button>} />
      ) : (
        <TableWrap>
          <Table>
            <THead>
              <tr>
                <TH>Day</TH>
                <TH>In</TH>
                <TH>Out</TH>
                <TH className="text-right">Hours</TH>
                <TH>Site</TH>
                <TH>Status</TH>
                <TH><span className="sr-only">Actions</span></TH>
              </tr>
            </THead>
            <tbody>
              {entries.map((e) => (
                <TR key={e.id}>
                  <TD className="whitespace-nowrap">{dayFmt.format(new Date(`${localDay(e.clock_in_at, tz)}T12:00:00Z`))}</TD>
                  <TD className="tabular">{timeFmt.format(new Date(e.clock_in_at))}</TD>
                  <TD className="tabular">{e.clock_out_at ? timeFmt.format(new Date(e.clock_out_at)) : "—"}</TD>
                  <TD className="text-right tabular">{formatMinutes(entryMinutes(e))}</TD>
                  <TD>{e.sites?.name ?? "—"}</TD>
                  <TD><TimeStatusBadge status={e.status} /></TD>
                  <TD className="text-right">
                    <CorrectionRequestButton timezone={tz} entry={{ id: e.id, clockIn: e.clock_in_at, clockOut: e.clock_out_at }} compact />
                  </TD>
                </TR>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      )}

      {requests && requests.length > 0 ? (
        <div className="mt-8">
          <h2 className="mb-2 text-sm font-semibold">My correction requests</h2>
          <ul className="divide-y divide-border rounded-lg border border-border">
            {requests.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm">
                <span className="min-w-0 truncate">{r.reason}</span>
                <span className={r.status === "approved" ? "text-success" : r.status === "rejected" ? "text-danger" : "text-warning"}>
                  {r.status[0]!.toUpperCase() + r.status.slice(1)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
