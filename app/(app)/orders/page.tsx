import Link from "next/link";
import { ClipboardList, Search } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { atLeast } from "@/lib/auth/roles";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { ProgressBar } from "@/components/ui/progress";
import { inputClass } from "@/components/ui/input";
import { WorkOrderDialog } from "@/features/work-orders/components/forms";
import { WorkOrderStatusBadge } from "@/features/work-orders/components/status-badge";
import { cn } from "@/lib/utils";

export const metadata = { title: "Work orders" };

const FILTERS = [
  { key: "active", label: "Active" },
  { key: "completed", label: "Completed" },
  { key: "all", label: "All" },
] as const;

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ q?: string; show?: string }> }) {
  const ctx = await requireSession();
  const sp = await searchParams;
  const show = FILTERS.some((f) => f.key === sp.show) ? sp.show! : "active";
  const q = (sp.q ?? "").trim().slice(0, 60);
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
  const { data: progress } = partIds.length ? await ctx.supabase.from("part_progress").select("*").in("part_id", partIds) : { data: [] };
  const byWo = new Map<string, { req: number; done: number }>();
  for (const p of progress ?? []) {
    const cur = byWo.get(p.work_order_id!) ?? { req: 0, done: 0 };
    cur.req += p.quantity_required ?? 0;
    cur.done += Math.min(p.quantity_required ?? 0, p.pieces_machined || p.pieces_cut || 0);
    byWo.set(p.work_order_id!, cur);
  }
  const today = new Date().toISOString().slice(0, 10);
  const dateFmt = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", timeZone: "UTC" });

  return (
    <div>
      <PageHeader title="Work orders" actions={atLeast(ctx.role, "supervisor") ? <WorkOrderDialog /> : null} />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <form className="relative flex-1" role="search">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input name="q" defaultValue={q} placeholder="Search number or customer" aria-label="Search work orders" className={cn(inputClass, "pl-9")} />
          {show !== "active" ? <input type="hidden" name="show" value={show} /> : null}
        </form>
        <nav className="flex gap-1 rounded-md bg-surface p-1" aria-label="Status filter">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={`/orders?show=${f.key}${q ? `&q=${encodeURIComponent(q)}` : ""}`}
              aria-current={show === f.key ? "page" : undefined}
              className={cn("flex h-9 items-center rounded-sm px-3 text-sm", show === f.key ? "bg-canvas font-medium shadow-sm" : "text-muted hover:text-text")}
            >
              {f.label}
            </Link>
          ))}
        </nav>
      </div>
      {!orders || orders.length === 0 ? (
        <EmptyState icon={ClipboardList} title={q ? "No matches" : "No work orders"} description={q ? "Try a different number or customer." : "Work orders created by supervisors appear here."} />
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {orders.map((o) => {
            const prog = byWo.get(o.id) ?? { req: 0, done: 0 };
            const overdue = o.due_date && o.due_date < today && !["completed", "cancelled"].includes(o.status);
            return (
              <li key={o.id}>
                <Link href={`/orders/${o.id}`} className="grid gap-2 px-4 py-3 hover:bg-surface sm:grid-cols-[1fr_200px_120px] sm:items-center">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{o.number}</span>
                      <WorkOrderStatusBadge status={o.status} />
                    </div>
                    <div className="truncate text-sm text-muted">
                      {o.customer ?? "No customer"} · {o.parts.map((p) => p.part_number).join(", ") || "no parts"}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-xs text-muted"><span>Progress</span><span className="tabular">{prog.done}/{prog.req || o.quantity_ordered}</span></div>
                    <ProgressBar value={prog.done} max={prog.req || o.quantity_ordered} label={`${o.number} progress`} />
                  </div>
                  <div className={cn("text-sm sm:text-right", overdue ? "font-medium text-danger" : "text-muted")}>
                    {o.due_date ? `Due ${dateFmt.format(new Date(`${o.due_date}T12:00:00Z`))}` : "No due date"}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
