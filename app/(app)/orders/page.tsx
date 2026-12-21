import Link from "next/link";
import { ClipboardList, Search, Table2, KanbanSquare, Package, Scissors, Gauge, CalendarDays, Layers, FileUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requireSession } from "@/lib/auth/session";
import { atLeast } from "@/lib/auth/roles";
import { PageHeader } from "@/components/workspace/page-header";
import { ViewTabs, ViewPills } from "@/components/workspace/view-tabs";
import { DataTable, Row, Cell, RowGroup, MoreCell, type Column } from "@/components/workspace/data-table";
import { BoardView, BoardCard } from "@/components/workspace/board-view";
import { CalcFooter } from "@/components/workspace/section";
import { Chip } from "@/components/workspace/chip";
import { currentStage, stageColumns, stageTone } from "@/features/work-orders/stage";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress";
import { inputClass } from "@/components/ui/input";
import { WorkOrderDialog } from "@/features/work-orders/components/forms";
import { WorkOrderStatusBadge } from "@/features/work-orders/components/status-badge";
import { cn } from "@/lib/utils";
import { partStages, rollUp } from "@/features/work-orders/progress";

export const metadata = { title: "Work orders" };

const FILTERS = [
  { key: "active", label: "Active" },
  { key: "completed", label: "Completed" },
  { key: "all", label: "All" },
] as const;

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ q?: string; show?: string; view?: string }> }) {
  const ctx = await requireSession();
  const sp = await searchParams;
  const show = FILTERS.some((f) => f.key === sp.show) ? sp.show! : "active";
  const q = (sp.q ?? "").trim().slice(0, 60);
  const view = sp.view === "board" ? "board" : "table";
  let query = ctx.supabase
    .from("work_orders")
    .select("id, number, customer, due_date, status, quantity_ordered, parts(id, part_number, name)")
    .eq("organization_id", ctx.org.id);
  if (show === "active") query = query.in("status", ["open", "in_progress", "on_hold"]);
  if (show === "completed") query = query.eq("status", "completed");
  if (q) {
    const safe = q.replace(/[%,()]/g, " ");
    query = query.or(`number.ilike.%${safe}%,customer.ilike.%${safe}%`);
  }
  const { data: orders } = await query.order("due_date", { ascending: true, nullsFirst: false }).limit(200);
  const partIds = (orders ?? []).flatMap((o) => o.parts.map((p) => p.id));
  const stagesBy = await partStages(ctx, { partIds });
  const byWo = rollUp(stagesBy);
  const today = new Date().toISOString().slice(0, 10);
  const dateFmt = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", timeZone: "UTC" });

  const href = (o: { show?: string; view?: string }) => {
    const p = new URLSearchParams();
    const sh = o.show ?? show;
    const vw = o.view ?? view;
    if (sh !== "active") p.set("show", sh);
    if (vw !== "table") p.set("view", vw);
    if (q) p.set("q", q);
    const s = p.toString();
    return s ? `/orders?${s}` : "/orders";
  };
  const due = (d: string | null) => (d ? `Due ${dateFmt.format(new Date(`${d}T12:00:00Z`))}` : "No due date");
  const isOverdue = (o: { due_date: string | null; status: string }) => Boolean(o.due_date && o.due_date < today && !["completed", "cancelled"].includes(o.status));
  // All stage labels seen (Saw, OP1, OP2…), for per-op footers and board columns.
  const columnsFor = stageColumns([...stagesBy.values()].flatMap((s) => s.stages.map((x) => x.label)));
  const opLabels = columnsFor.filter((c) => c !== "Done");

  const columns: Column[] = [
    { key: "part", label: "Part", icon: Package },
    { key: "stages", label: "Counters", icon: Layers, className: "min-w-64" },
    { key: "finished", label: "Finished", icon: Gauge, className: "min-w-36" },
    { key: "stage", label: "Stage", icon: Scissors },
    { key: "more", label: "More", srOnly: true, className: "w-0 p-0" },
  ];

  return (
    <div>
      <PageHeader
        icon={ClipboardList}
        tone="blue"
        title="Work orders"
        bullets={[
          { label: "Grouped by work order", text: "each part shows its Saw, OP1, OP2… counters" },
          { label: "Board", href: href({ view: "board" }), text: "shows where every part is right now" },
        ]}
        actions={atLeast(ctx.role, "supervisor") ? (
          <div className="flex flex-wrap gap-2">
            <Button asChild><Link href="/orders/from-drawing"><FileUp /> New from drawing</Link></Button>
            <WorkOrderDialog />
          </div>
        ) : null}
      />
      <ViewTabs
        label="Views"
        active={view}
        items={[
          { key: "table", label: "Table", href: href({ view: "table" }), icon: Table2 },
          { key: "board", label: "Board", href: href({ view: "board" }), icon: KanbanSquare },
        ]}
      />
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <form className="relative flex-1" role="search">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input name="q" defaultValue={q} placeholder="Search number or customer" aria-label="Search work orders" className={cn(inputClass, "pl-9")} />
          {show !== "active" ? <input type="hidden" name="show" value={show} /> : null}
          {view !== "table" ? <input type="hidden" name="view" value={view} /> : null}
        </form>
        <ViewPills label="Status filter" active={show} items={FILTERS.map((f) => ({ key: f.key, label: f.label, href: href({ show: f.key }) }))} />
      </div>
      {!orders || orders.length === 0 ? (
        <EmptyState icon={ClipboardList} title={q ? "No matches" : "No work orders"} description={q ? "Try a different number or customer." : "Work orders created by supervisors appear here."} />
      ) : view === "board" ? (
        <BoardView
          label="Parts by stage"
          columns={columnsFor.map((col) => ({
            key: col,
            title: col,
            tone: stageTone(col),
            cards: orders.flatMap((o) =>
              o.parts
                .filter((p) => {
                  const st = stagesBy.get(p.id);
                  return st ? currentStage(st.stages, st.required) === col : col === "Saw";
                })
                .map((p) => {
                  const st = stagesBy.get(p.id);
                  return (
                    <BoardCard
                      key={p.id}
                      href={`/parts/${p.id}`}
                      title={<>{p.part_number}<span className="block text-xs font-normal text-muted">{o.number} · {o.customer ?? "No customer"}</span></>}
                      icon={Package}
                      chips={st ? st.stages.map((x) => <Chip key={x.label} size="sm" tone={stageTone(x.label)} className="tabular">{x.label} {x.done}/{st.required}</Chip>) : null}
                      meta={<span className={isOverdue(o) ? "font-medium text-danger" : undefined}>{due(o.due_date)}</span>}
                    />
                  );
                }),
            ),
          }))}
        />
      ) : (
        <DataTable bodies bordered caption="Work orders and their parts" minWidth={760} columns={columns}
          footer={orders.length < 2 ? undefined : <CalcFooter items={[{ label: "Orders", value: orders.length }, { label: "Complete", value: `${[...byWo.values()].reduce((s, w) => s + w.done, 0)}/${orders.reduce((s, o) => s + ((byWo.get(o.id)?.req || o.quantity_ordered) ?? 0), 0)}` }]} />}
        >
          {orders.map((o) => {
            const prog = byWo.get(o.id) ?? { req: 0, done: 0 };
            const req = prog.req || o.quantity_ordered;
            const parts = o.parts.map((p) => ({ p, st: stagesBy.get(p.id) }));
            const footer = [
              { label: "Complete", value: `${prog.done}/${req}` },
              ...opLabels
                .filter((l) => parts.some((x) => x.st?.stages.some((s) => s.label === l)))
                .map((l) => ({ label: l, value: `${parts.reduce((s, x) => s + (x.st?.stages.find((y) => y.label === l)?.done ?? 0), 0)}/${parts.reduce((s, x) => s + (x.st?.stages.some((y) => y.label === l) ? x.st.required : 0), 0)}` })),
            ];
            return (
              <RowGroup
                key={o.id}
                colSpan={columns.length}
                icon={ClipboardList}
                count={o.parts.length}
                title={
                  <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 no-underline">
                    <Link href={`/orders/${o.id}`} className="font-semibold underline decoration-border-strong underline-offset-4 hover:decoration-accent">{o.number}</Link>
                    <span className="font-normal text-muted">{o.customer ?? "No customer"}</span>
                    <WorkOrderStatusBadge status={o.status} />
                    <span className={cn("inline-flex items-center gap-1 text-xs font-normal", isOverdue(o) ? "font-medium text-danger" : "text-muted")}><CalendarDays className="size-3.5" aria-hidden />{due(o.due_date)}</span>
                  </span>
                }
                footer={footer}
              >
                {parts.length === 0 ? (
                  <Row>
                    <Cell primary className="text-sm font-normal text-muted">No parts yet</Cell>
                    <Cell /><Cell /><Cell /><Cell />
                  </Row>
                ) : parts.map(({ p, st }) => {
                  const r = st?.required ?? o.quantity_ordered;
                  const stage = st ? currentStage(st.stages, st.required) : "Saw";
                  return (
                    <Row key={p.id}>
                      <Cell primary>
                        <Link href={`/parts/${p.id}`} className="font-medium underline decoration-border-strong underline-offset-4 hover:decoration-accent">{p.part_number}</Link>
                        <span className="block text-xs font-normal text-muted">{p.name}</span>
                      </Cell>
                      <Cell label="Counters" more>
                        <span className="flex flex-wrap justify-end gap-1 md:justify-start">
                          {(st?.stages ?? []).map((x) => <Chip key={x.label} size="sm" tone={stageTone(x.label)} className="tabular">{x.label} {x.done}/{r}</Chip>)}
                        </span>
                      </Cell>
                      <Cell label="Finished">
                        <span className="flex items-center gap-2">
                          <ProgressBar value={Math.min(r, st?.finished ?? 0)} max={r} label={`${p.part_number} progress`} className="w-24 md:flex-1" />
                          <span className="text-xs tabular text-muted">{Math.min(r, st?.finished ?? 0)}/{r}</span>
                        </span>
                      </Cell>
                      <Cell label="Stage"><Chip size="sm" dot tone={stageTone(stage)}>{stage}</Chip></Cell>
                      <MoreCell />
                    </Row>
                  );
                })}
              </RowGroup>
            );
          })}
        </DataTable>
      )}
    </div>
  );
}
