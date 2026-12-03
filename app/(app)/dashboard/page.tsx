import Link from "next/link";
import { ArrowRight, ShieldAlert, UserCheck, ClipboardCheck, Hammer } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { atLeast } from "@/lib/auth/roles";
import { PageHeader } from "@/components/ui/page-header";
import { Stat } from "@/components/ui/stat";
import { FormAlert } from "@/components/ui/form-alert";
import { ProgressBar } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { visibleModules } from "@/features/registry";
import { ClockCardServer } from "@/features/time-clock/components/clock-card-server";
import { WorkOrderStatusBadge } from "@/features/work-orders/components/status-badge";
import { recentJobs } from "@/features/production/queries";
import { partStages, rollUp } from "@/features/work-orders/progress";
import { addDays, dailyTotals, formatMinutes, localDay, weekStart, zonedDayStartIso } from "@/lib/time/duration";

export const metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const ctx = await requireSession();
  const sp = await searchParams;
  const tz = ctx.settings.timezone;
  const today = localDay(new Date().toISOString(), tz);
  const wk = weekStart(today, ctx.settings.week_starts_on);
  const supervisor = atLeast(ctx.role, "supervisor");
  const modules = visibleModules(ctx.departments.map((d) => d.key), ctx.myDepartments);

  const [{ data: weekEntries }, recent, { data: orders }, sup] = await Promise.all([
    ctx.supabase.from("time_entries").select("clock_in_at, clock_out_at").eq("user_id", ctx.userId).eq("organization_id", ctx.org.id).gte("clock_in_at", zonedDayStartIso(wk, tz)).lt("clock_in_at", zonedDayStartIso(addDays(wk, 7), tz)),
    recentJobs(ctx, undefined, 4),
    ctx.supabase.from("work_orders").select("id, number, customer, due_date, status, quantity_ordered, parts(id)").eq("organization_id", ctx.org.id).in("status", ["open", "in_progress"]).order("due_date", { ascending: true, nullsFirst: false }).limit(5),
    supervisor
      ? Promise.all([
          ctx.supabase.from("time_entries").select("id", { count: "exact", head: true }).eq("organization_id", ctx.org.id).is("clock_out_at", null),
          ctx.supabase.from("time_entries").select("id", { count: "exact", head: true }).eq("organization_id", ctx.org.id).eq("status", "needs_review"),
          ctx.supabase.from("inspection_records").select("id", { count: "exact", head: true }).eq("organization_id", ctx.org.id).eq("type", "first_run").is("approved_at", null).is("deleted_at", null),
          ctx.supabase.from("tool_life_stats").select("tool_id", { count: "exact", head: true }).eq("organization_id", ctx.org.id).in("life_status", ["near", "over"]),
          ctx.supabase.from("machines").select("id, status").eq("organization_id", ctx.org.id).eq("department", "turning").neq("status", "retired"),
          ctx.supabase.from("machine_checks").select("machine_id, has_issue, cleared_at").eq("organization_id", ctx.org.id).eq("check_date", today),
        ])
      : Promise.resolve(null),
  ]);
  const totals = dailyTotals(weekEntries ?? [], tz);
  const weekMin = [...totals.values()].reduce((a, b) => a + b, 0);
  const partIds = (orders ?? []).flatMap((o) => o.parts.map((p) => p.id));
  const woProg = rollUp(await partStages(ctx, { partIds }));
  const first = ctx.profile.full_name.split(" ")[0] || "there";
  const dateLabel = new Intl.DateTimeFormat("en-CA", { weekday: "long", month: "long", day: "numeric", timeZone: tz }).format(new Date());

  return (
    <div className="space-y-6">
      <PageHeader title={`Hello, ${first}`} description={dateLabel} className="mb-0" />
      {sp.denied ? <FormAlert tone="warning">You do not have access to that page. Ask an admin if you need it.</FormAlert> : null}

      <ClockCardServer ctx={ctx} />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Today" value={formatMinutes(totals.get(today) ?? 0)} />
        <Stat label="This week" value={formatMinutes(weekMin)} />
        {supervisor && sup ? (
          <>
            <Link href="/team" className="rounded-lg focus-visible:outline-2"><Stat label="Clocked in now" value={sup[0].count ?? 0} className="hover:bg-surface" hint={<span className="inline-flex items-center gap-1"><UserCheck className="size-3" /> Who&apos;s in</span>} /></Link>
            <Link href="/review" className="rounded-lg"><Stat label="Time to review" value={sup[1].count ?? 0} className={(sup[1].count ?? 0) > 0 ? "border-warning/40 hover:bg-surface" : "hover:bg-surface"} hint={<span className="inline-flex items-center gap-1"><ShieldAlert className="size-3" /> Review queue</span>} /></Link>
          </>
        ) : null}
      </div>

      {supervisor && sup && ((sup[2].count ?? 0) > 0 || (sup[3].count ?? 0) > 0) ? (
        <div className="grid gap-3 sm:grid-cols-2">
          {(sup[2].count ?? 0) > 0 ? (
            <Link href="/turning/inspection" className="flex items-center justify-between rounded-lg border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning">
              <span className="flex items-center gap-2"><ClipboardCheck className="size-4" aria-hidden /> {sup[2].count} first run{sup[2].count === 1 ? "" : "s"} waiting for approval</span>
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          ) : null}
          {(sup[3].count ?? 0) > 0 ? (
            <Link href="/turning/tools" className="flex items-center justify-between rounded-lg border border-warning/30 bg-warning-soft px-4 py-3 text-sm text-warning">
              <span className="flex items-center gap-2"><Hammer className="size-4" aria-hidden /> {sup[3].count} tool{sup[3].count === 1 ? "" : "s"} near or past expected life</span>
              <ArrowRight className="size-4" aria-hidden />
            </Link>
          ) : null}
        </div>
      ) : null}

      {supervisor && sup && ctx.myDepartments.includes("turning") && (sup[4].data?.length ?? 0) > 0 ? (() => {
        const available = new Set((sup[4].data ?? []).filter((m) => m.status === "active").map((m) => m.id));
        const outOfService = (sup[4].data?.length ?? 0) - available.size;
        const checked = (sup[5].data ?? []).filter((c) => available.has(c.machine_id)).length;
        const lathes = available.size;
        const problems = (sup[5].data ?? []).filter((c) => c.has_issue && !c.cleared_at).length;
        const allDone = checked >= lathes && problems === 0;
        return (
          <Link
            href="/turning/checklist"
            className={`flex items-center justify-between rounded-lg border px-4 py-3 text-sm ${allDone ? "border-success/30 bg-success-soft text-success" : problems ? "border-danger/30 bg-danger-soft text-danger" : "border-warning/30 bg-warning-soft text-warning"}`}
          >
            <span className="flex items-center gap-2">
              <ClipboardCheck className="size-4" aria-hidden /> Daily lathe checks: {checked} of {lathes} available lathes done today
              {problems ? ` · ${problems} lathe${problems === 1 ? "" : "s"} blocked by a reported problem` : ""}
              {outOfService ? ` · ${outOfService} crashed or down` : ""}
            </span>
            <ArrowRight className="size-4" aria-hidden />
          </Link>
        );
      })() : null}

      {modules.length ? (
        <section aria-labelledby="qa">
          <h2 id="qa" className="mb-3 text-sm font-semibold">Quick actions</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {modules.map((m) => (
              <div key={m.key} className="rounded-lg border border-border p-4">
                <div className="mb-3 flex items-center gap-2 font-medium"><m.icon className="size-4 text-accent" aria-hidden /> {m.name}</div>
                <div className="flex flex-col gap-1.5">
                  {m.quickActions.map((a, i) => (
                    <Button key={a.href + a.label} asChild variant={i === 0 ? "primary" : "secondary"} className="justify-between">
                      <Link href={a.href}>{a.label} <ArrowRight aria-hidden /></Link>
                    </Button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section aria-labelledby="my-work">
          <h2 id="my-work" className="mb-3 text-sm font-semibold">Your recent jobs</h2>
          {recent.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border-strong px-4 py-6 text-center text-sm text-muted">Jobs you log against appear here for quick access.</p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {recent.map((j) => (
                <li key={j.partId}>
                  <Link href={`/parts/${j.partId}`} className="flex items-center justify-between gap-2 px-4 py-3 hover:bg-surface">
                    <span className="min-w-0">
                      <span className="block font-medium">{j.workOrderNumber} · {j.partNumber}</span>
                      <span className="block truncate text-sm text-muted">{j.partName}{j.customer ? ` · ${j.customer}` : ""}</span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-muted" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-labelledby="due">
          <div className="mb-3 flex items-center justify-between">
            <h2 id="due" className="text-sm font-semibold">Due soon</h2>
            <Link href="/orders" className="text-sm font-medium text-accent hover:underline">All orders</Link>
          </div>
          <ul className="divide-y divide-border rounded-lg border border-border">
            {(orders ?? []).map((o) => {
              const p = woProg.get(o.id) ?? { req: o.quantity_ordered, done: 0 };
              return (
                <li key={o.id}>
                  <Link href={`/orders/${o.id}`} className="block px-4 py-3 hover:bg-surface">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 font-medium">{o.number} <WorkOrderStatusBadge status={o.status} /></span>
                      <span className="text-sm text-muted">{o.due_date ?? "—"}</span>
                    </div>
                    <ProgressBar value={p.done} max={p.req || o.quantity_ordered} label={`${o.number} progress`} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
