import Link from "next/link";
import { ArrowRight, ShieldAlert, UserCheck, ClipboardCheck, Hammer, Clock, PenLine, LayoutDashboard, ClipboardList, CalendarRange, Briefcase, Flag, CircleDot, FileText, CalendarDays, Gauge } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { atLeast } from "@/lib/auth/roles";
import { PageHeader } from "@/components/workspace/page-header";
import { TwoColumnPage, AsideSection, ActionList, ActionLink } from "@/components/workspace/two-column";
import { SectionHeading, CalcFooter } from "@/components/workspace/section";
import { DataTable, Row, Cell, type Column } from "@/components/workspace/data-table";
import { Chip, StatusChip, CountBadge } from "@/components/workspace/chip";
import { FLAG_TONE } from "@/lib/chips";
import { FormAlert } from "@/components/ui/form-alert";
import { ProgressBar } from "@/components/ui/progress";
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
  const turning = modules.find((m) => m.key === "turning");
  const logModule = modules.length === 1 ? modules[0] : null;
  const logHref = logModule ? logModule.basePath : "/log";

  // Lathe checks (supervisors in Turning). Same numbers as before.
  const lathe = supervisor && sup && ctx.myDepartments.includes("turning") && (sup[4].data?.length ?? 0) > 0 ? (() => {
    const available = new Set((sup[4].data ?? []).filter((m) => m.status === "active").map((m) => m.id));
    return {
      lathes: available.size,
      outOfService: (sup[4].data?.length ?? 0) - available.size,
      checked: (sup[5].data ?? []).filter((c) => available.has(c.machine_id)).length,
      problems: (sup[5].data ?? []).filter((c) => c.has_issue && !c.cleared_at).length,
    };
  })() : null;

  const flags = supervisor && sup ? [
    { key: "review", href: "/review", icon: ShieldAlert, label: "Time entries to review", count: sup[1].count ?? 0 },
    { key: "first-run", href: "/turning/inspection", icon: ClipboardCheck, label: "First runs waiting for approval", count: sup[2].count ?? 0 },
    { key: "tools", href: "/turning/tools", icon: Hammer, label: "Tools near or past expected life", count: sup[3].count ?? 0 },
  ] : [];
  const openFlags = flags.filter((f) => f.count > 0);

  const jobColumns: Column[] = [
    { key: "job", label: "Job", icon: FileText },
    { key: "customer", label: "Customer", icon: Briefcase },
    { key: "go", label: "Open", srOnly: true, className: "w-0" },
  ];
  const orderColumns: Column[] = [
    { key: "wo", label: "Work order", icon: ClipboardList },
    { key: "status", label: "Status", icon: CircleDot },
    { key: "due", label: "Due", icon: CalendarDays },
    { key: "progress", label: "Progress", icon: Gauge, className: "min-w-40" },
  ];

  return (
    <div>
      <PageHeader
        icon={LayoutDashboard}
        title={`Hello, ${first}`}
        bullets={[
          { label: "Today", text: dateLabel },
          { label: "Timesheet", href: "/timesheet", text: <>today <strong className="font-semibold text-text tabular">{formatMinutes(totals.get(today) ?? 0)}</strong>, this week <strong className="font-semibold text-text tabular">{formatMinutes(weekMin)}</strong></> },
          ...(supervisor && sup ? [{ label: "Who's in", href: "/team", text: <><strong className="font-semibold text-text tabular">{sup[0].count ?? 0}</strong> clocked in now</> }] : []),
        ]}
      />
      {sp.denied ? <FormAlert tone="warning" className="mb-6">You do not have access to that page. Ask an admin if you need it.</FormAlert> : null}

      <TwoColumnPage
        aside={
          <>
            <AsideSection title="Quick actions" id="qa">
              <ActionList label="Quick actions">
                <ActionLink href="/clock" icon={Clock} primary>Clock in / out</ActionLink>
                {modules.length ? <ActionLink href={logHref} icon={PenLine} primary>Log pieces</ActionLink> : null}
                {turning ? <ActionLink href="/turning/checklist" icon={ClipboardCheck} primary>Start checklist</ActionLink> : null}
                {modules.flatMap((m) => m.quickActions.filter((a) => a.href !== logHref && a.href !== "/turning/checklist" && !/^Log (pieces|a cut)$/.test(a.label)).map((a) => (
                  <ActionLink key={m.key + a.href + a.label} href={a.href} icon={m.icon}>{a.label}</ActionLink>
                )))}
              </ActionList>
            </AsideSection>
            <AsideSection title="Pages" id="pages">
              <ActionList label="Pages">
                {modules.map((m) => <ActionLink key={m.key} href={m.homePath ?? m.basePath} icon={m.icon}>{m.name}</ActionLink>)}
                <ActionLink href="/orders" icon={ClipboardList}>Work orders</ActionLink>
                <ActionLink href="/timesheet" icon={CalendarRange}>Timesheet</ActionLink>
                {supervisor ? <ActionLink href="/team" icon={UserCheck} badge={sup ? <CountBadge>{sup[0].count ?? 0}</CountBadge> : null}>Who&apos;s in</ActionLink> : null}
                {supervisor ? <ActionLink href="/review" icon={ShieldAlert} badge={sup && (sup[1].count ?? 0) > 0 ? <Chip size="sm" tone={FLAG_TONE}>{sup[1].count}</Chip> : null}>Time review</ActionLink> : null}
              </ActionList>
            </AsideSection>
          </>
        }
      >
        <ClockCardServer ctx={ctx} />

        {lathe ? (
          <section aria-labelledby="lathe-checks">
            <SectionHeading id="lathe-checks" title="Lathe checks" icon={ClipboardCheck} actions={<Link href="/turning/checklist" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-accent hover:underline sm:min-h-0">Open board <ArrowRight className="size-4" aria-hidden /></Link>} />
            <Link
              href="/turning/checklist"
              className="block rounded-lg border border-border px-4 py-3 transition-shadow duration-150 hover:shadow-lift"
            >
              <span className="flex flex-wrap items-center gap-2 text-sm">
                {lathe.checked >= lathe.lathes && lathe.problems === 0
                  ? <StatusChip spec={{ tone: "green", label: "All checked" }} />
                  : <StatusChip spec={{ tone: "yellow", label: `${lathe.lathes - Math.min(lathe.checked, lathe.lathes)} still to check` }} />}
                {lathe.problems ? <StatusChip spec={{ tone: "red", label: `${lathe.problems} blocked by a problem` }} /> : null}
                {lathe.outOfService ? <StatusChip spec={{ tone: "orange", label: `${lathe.outOfService} crashed or down` }} /> : null}
                <span className="text-muted">Daily lathe checks: {lathe.checked} of {lathe.lathes} available lathes done today</span>
              </span>
            </Link>
            <CalcFooter items={[{ label: "Checked", value: `${lathe.checked}/${lathe.lathes}` }, { label: "Problems", value: lathe.problems }, { label: "Out of service", value: lathe.outOfService }]} />
          </section>
        ) : null}

        {supervisor && sup ? (
          <section aria-labelledby="flagged">
            <SectionHeading id="flagged" title="Flagged items" icon={Flag} count={openFlags.reduce((s, f) => s + f.count, 0)} />
            {openFlags.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border-strong px-4 py-5 text-center text-sm text-muted">Nothing needs attention right now.</p>
            ) : (
              <ul className="divide-y divide-border border-y border-border">
                {openFlags.map((f) => (
                  <li key={f.key}>
                    <Link href={f.href} className="flex min-h-12 items-center justify-between gap-3 px-1 py-2 text-sm hover:bg-hover">
                      <span className="flex items-center gap-2"><f.icon className="size-4 text-subtle" aria-hidden /> {f.label}</span>
                      <span className="flex items-center gap-2"><Chip tone={FLAG_TONE} dot size="sm">{f.count}</Chip><ArrowRight className="size-4 text-subtle" aria-hidden /></span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <CalcFooter items={flags.map((f) => ({ label: f.key === "review" ? "Time" : f.key === "first-run" ? "First runs" : "Tools", value: f.count }))} />
          </section>
        ) : null}

        <section aria-labelledby="my-work">
          <SectionHeading id="my-work" title="My work" icon={Briefcase} count={recent.length} />
          {recent.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border-strong px-4 py-6 text-center text-sm text-muted">Jobs you log against appear here for quick access.</p>
          ) : (
            <DataTable caption="Your recent jobs" columns={jobColumns} footer={<CalcFooter items={[{ label: "Count", value: recent.length }]} />}>
              {recent.map((j) => (
                <Row key={j.partId}>
                  <Cell primary>
                    <Link href={`/parts/${j.partId}`} className="font-medium underline decoration-border-strong underline-offset-4 hover:decoration-accent">{j.workOrderNumber} · {j.partNumber}</Link>
                    <span className="block text-xs font-normal text-muted">{j.partName}</span>
                  </Cell>
                  <Cell label="Customer" className="text-muted">{j.customer ?? "—"}</Cell>
                  <Cell className="text-right"><Link href={`/parts/${j.partId}`} aria-label={`Open ${j.partNumber}`} className="inline-flex size-9 items-center justify-center rounded-md text-subtle hover:bg-hover hover:text-text"><ArrowRight className="size-4" aria-hidden /></Link></Cell>
                </Row>
              ))}
            </DataTable>
          )}
        </section>

        <section aria-labelledby="due">
          <SectionHeading id="due" title="Due soon" icon={CalendarDays} count={orders?.length ?? 0} actions={<Link href="/orders" className="inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline sm:min-h-0">All orders</Link>} />
          <DataTable caption="Open work orders, soonest due first" columns={orderColumns} footer={<CalcFooter items={[{ label: "Open", value: orders?.length ?? 0 }, { label: "Complete", value: `${(orders ?? []).reduce((s, o) => s + (woProg.get(o.id)?.done ?? 0), 0)}/${(orders ?? []).reduce((s, o) => s + ((woProg.get(o.id)?.req || o.quantity_ordered) ?? 0), 0)}` }]} />}>
            {(orders ?? []).map((o) => {
              const p = woProg.get(o.id) ?? { req: o.quantity_ordered, done: 0 };
              return (
                <Row key={o.id}>
                  <Cell primary className="whitespace-nowrap">
                    <Link href={`/orders/${o.id}`} className="font-medium underline decoration-border-strong underline-offset-4 hover:decoration-accent">{o.number}</Link>
                    <span className="block text-xs font-normal text-muted">{o.customer}</span>
                  </Cell>
                  <Cell label="Status"><WorkOrderStatusBadge status={o.status} /></Cell>
                  <Cell label="Due" className="whitespace-nowrap tabular text-muted">{o.due_date ?? "—"}</Cell>
                  <Cell label="Progress"><ProgressBar value={p.done} max={p.req || o.quantity_ordered} label={`${o.number} progress`} /></Cell>
                </Row>
              );
            })}
          </DataTable>
        </section>
      </TwoColumnPage>
    </div>
  );
}
