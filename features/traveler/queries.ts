import "server-only";
import type { SessionContext } from "@/lib/auth/session";
import type { TravelerEvent, TravelerInput, TravelerStep, EventKind } from "./route";

export type TokenStatus = "valid" | "replaced" | "invalid" | "none";

export interface HistoryRow {
  id: string;
  seq: number;
  step: TravelerStep;
  kind: EventKind;
  quantity: number | null;
  scrapQuantity: number | null;
  occurredAt: string;
  who: string;
  machine: string | null;
  location: string | null;
  materialText: string | null;
  heatLot: string | null;
  supplier: string | null;
  condition: string | null;
  carrier: string | null;
  trackingNumber: string | null;
  shipDate: string | null;
  comment: string | null;
  reason: string | null;
  source: string;
}

/** Resolve a scanned short id (and printed token) to a work order the user can see. */
export async function openTraveler(ctx: SessionContext, shortId: string, token: string | null) {
  const { data } = await ctx.supabase.rpc("traveler_open", { p_short_id: shortId, p_token: token ?? undefined });
  const r = data as { work_order_id: string; organization_id: string; short_id: string; token_status: TokenStatus } | null;
  // Only the company the user is signed in to (a person in two companies switches first).
  if (!r || r.organization_id !== ctx.org.id) return null;
  return r;
}

export async function loadTraveler(ctx: SessionContext, workOrderId: string) {
  const org = ctx.org.id;
  const [{ data: wo }, { data: events }, { data: saw }, { data: machines }, { data: traveler }] = await Promise.all([
    ctx.supabase.from("work_orders").select("*, parts(id, name, part_number, revision, material)").eq("id", workOrderId).eq("organization_id", org).maybeSingle(),
    ctx.supabase
      .from("traveler_events")
      .select("*, profiles(full_name)")
      .eq("organization_id", org)
      .eq("work_order_id", workOrderId)
      .order("seq"),
    ctx.supabase.from("production_logs").select("pieces").eq("organization_id", org).eq("work_order_id", workOrderId).eq("department", "saw").is("deleted_at", null),
    ctx.supabase.from("machines").select("id, name, department, status").eq("organization_id", org).neq("status", "retired").in("department", ["saw", "turning", "milling"]),
    ctx.supabase.from("travelers").select("short_id").eq("organization_id", org).eq("work_order_id", workOrderId).maybeSingle(),
  ]);
  if (!wo) return null;

  const machineName = new Map((machines ?? []).map((m) => [m.id, m.name]));
  const evs: TravelerEvent[] = (events ?? []).map((e) => ({ seq: Number(e.seq), step: e.step, kind: e.kind, quantity: e.quantity }));
  const input: TravelerInput = {
    ordered: wo.quantity_ordered,
    sawTotal: (saw ?? []).reduce((s, l) => s + (l.pieces ?? 0), 0),
    requiresSaw: wo.requires_saw,
    requiresMilling: wo.requires_milling,
    events: evs,
  };
  const history: HistoryRow[] = (events ?? []).map((e) => ({
    id: e.id,
    seq: Number(e.seq),
    step: e.step,
    kind: e.kind,
    quantity: e.quantity,
    scrapQuantity: e.scrap_quantity,
    occurredAt: e.occurred_at,
    who: (e.profiles as { full_name: string | null } | null)?.full_name ?? "Someone",
    machine: e.machine_id ? (machineName.get(e.machine_id) ?? "A machine") : null,
    location: e.location,
    materialText: e.material_text,
    heatLot: e.heat_lot,
    supplier: e.supplier,
    condition: e.condition,
    carrier: e.carrier,
    trackingNumber: e.tracking_number,
    shipDate: e.ship_date,
    comment: e.comment,
    reason: e.exception_reason,
    source: e.source,
  }));
  const sortedMachines = [...(machines ?? [])].sort((a, b) => a.department.localeCompare(b.department) || a.name.localeCompare(b.name, undefined, { numeric: true }));
  return { wo, input, history, machines: sortedMachines, shortId: traveler?.short_id ?? null };
}
