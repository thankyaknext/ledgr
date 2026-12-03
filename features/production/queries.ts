import "server-only";
import type { SessionContext } from "@/lib/auth/session";
import { addDays, zonedDayStartIso } from "@/lib/time/duration";
import { naturalCompare } from "@/lib/machines";

export interface JobOption {
  partId: string;
  workOrderId: string;
  workOrderNumber: string;
  partNumber: string;
  partName: string;
  customer: string | null;
  quantity: number;
}

export interface LogFilters {
  workOrderId?: string;
  partId?: string;
  machineId?: string;
  userId?: string;
  from?: string;
  to?: string;
}

const UUID = /^[0-9a-f-]{36}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export function parseLogFilters(sp: Record<string, string | string[] | undefined>): LogFilters {
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const id = (k: string) => (UUID.test(one(k) ?? "") ? one(k) : undefined);
  const day = (k: string) => (DAY.test(one(k) ?? "") ? one(k) : undefined);
  return { workOrderId: id("wo"), partId: id("part"), machineId: id("machine"), userId: id("user"), from: day("from"), to: day("to") };
}

export function filtersToQuery(f: LogFilters): string {
  const p = new URLSearchParams();
  if (f.workOrderId) p.set("wo", f.workOrderId);
  if (f.partId) p.set("part", f.partId);
  if (f.machineId) p.set("machine", f.machineId);
  if (f.userId) p.set("user", f.userId);
  if (f.from) p.set("from", f.from);
  if (f.to) p.set("to", f.to);
  return p.toString();
}

export const LOG_SELECT =
  "id, department, operation, pieces, notes, logged_at, user_id, work_order_id, part_id, machine_id, setup_id, updated_at, " +
  "profiles:profiles!production_logs_user_id_fkey(full_name, email), " +
  "work_orders:work_orders!production_logs_organization_id_work_order_id_fkey(number), " +
  "parts:parts!production_logs_organization_id_part_id_fkey(part_number, name), " +
  "machines:machines!production_logs_organization_id_machine_id_fkey(name), " +
  "cut_details(shape, unit, diameter, across_flats, thickness, width, outer_diameter, wall, length, material_grade, heat_lot)";

export interface LogRow {
  id: string;
  department: string;
  operation: string | null;
  pieces: number;
  notes: string | null;
  logged_at: string;
  user_id: string;
  work_order_id: string;
  part_id: string;
  machine_id: string | null;
  setup_id: string | null;
  updated_at: string;
  profiles: { full_name: string; email: string } | null;
  work_orders: { number: string } | null;
  parts: { part_number: string; name: string } | null;
  machines: { name: string } | null;
  cut_details: {
    shape: "round" | "square" | "hex" | "flat" | "tube";
    unit: "in" | "mm";
    diameter: number | null;
    across_flats: number | null;
    thickness: number | null;
    width: number | null;
    outer_diameter: number | null;
    wall: number | null;
    length: number;
    material_grade: string | null;
    heat_lot: string | null;
  } | null;
}

/** PostgREST returns cut_details as an array (composite FK); it is 1:1 in practice. */
type RawLogRow = Omit<LogRow, "cut_details"> & { cut_details: LogRow["cut_details"] | NonNullable<LogRow["cut_details"]>[] };
function normalizeLog<T extends RawLogRow>(r: T): Omit<T, "cut_details"> & { cut_details: LogRow["cut_details"] } {
  return { ...r, cut_details: Array.isArray(r.cut_details) ? (r.cut_details[0] ?? null) : r.cut_details };
}

export async function listProductionLogs(ctx: SessionContext, department: string | null, f: LogFilters, limit = 200): Promise<LogRow[]> {
  const tz = ctx.settings.timezone;
  let q = ctx.supabase.from("production_logs").select(LOG_SELECT).eq("organization_id", ctx.org.id).is("deleted_at", null);
  if (department) q = q.eq("department", department);
  if (f.workOrderId) q = q.eq("work_order_id", f.workOrderId);
  if (f.partId) q = q.eq("part_id", f.partId);
  if (f.machineId) q = q.eq("machine_id", f.machineId);
  if (f.userId) q = q.eq("user_id", f.userId);
  if (f.from) q = q.gte("logged_at", zonedDayStartIso(f.from, tz));
  if (f.to) q = q.lt("logged_at", zonedDayStartIso(addDays(f.to, 1), tz));
  const { data, error } = await q.order("logged_at", { ascending: false }).limit(limit);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as RawLogRow[]).map(normalizeLog);
}

/** Last jobs this user logged against (for "recent" chips and pre-fill). */
export async function recentJobs(ctx: SessionContext, department?: string, max = 5): Promise<JobOption[]> {
  let q = ctx.supabase
    .from("production_logs")
    .select("part_id, work_order_id, logged_at, parts:parts!production_logs_organization_id_part_id_fkey(part_number, name, quantity), work_orders:work_orders!production_logs_organization_id_work_order_id_fkey(number, customer, quantity_ordered, status)")
    .eq("organization_id", ctx.org.id)
    .eq("user_id", ctx.userId)
    .is("deleted_at", null)
    .order("logged_at", { ascending: false })
    .limit(60);
  if (department) q = q.eq("department", department);
  const { data } = await q;
  const seen = new Set<string>();
  const out: JobOption[] = [];
  for (const r of data ?? []) {
    if (seen.has(r.part_id) || !r.parts || !r.work_orders) continue;
    if (r.work_orders.status === "completed" || r.work_orders.status === "cancelled") continue;
    seen.add(r.part_id);
    out.push({
      partId: r.part_id,
      workOrderId: r.work_order_id,
      workOrderNumber: r.work_orders.number,
      partNumber: r.parts.part_number,
      partName: r.parts.name,
      customer: r.work_orders.customer,
      quantity: r.parts.quantity ?? r.work_orders.quantity_ordered,
    });
    if (out.length >= max) break;
  }
  return out;
}

export async function machinesFor(ctx: SessionContext, department?: string) {
  let q = ctx.supabase
    .from("machines")
    .select("id, name, department, status, machine_type, status_note, status_changed_at, changer:profiles!machines_status_changed_by_fkey(full_name)")
    .eq("organization_id", ctx.org.id)
    .neq("status", "retired");
  if (department) q = q.eq("department", department);
  const { data } = await q;
  return (data ?? []).sort((a, b) => naturalCompare(a.name, b.name));
}

export async function orgPeople(ctx: SessionContext) {
  const { data } = await ctx.supabase
    .from("memberships")
    .select("user_id, profiles(full_name, email)")
    .eq("organization_id", ctx.org.id)
    .eq("active", true);
  return (data ?? []).map((m) => ({ id: m.user_id, name: m.profiles?.full_name || m.profiles?.email || "Unknown" })).sort((a, b) => a.name.localeCompare(b.name));
}

export async function partProgress(ctx: SessionContext, partIds: string[]) {
  if (partIds.length === 0) return new Map<string, { required: number; cut: number; machined: number }>();
  const { data } = await ctx.supabase.from("part_progress").select("*").in("part_id", partIds);
  return new Map((data ?? []).map((r) => [r.part_id!, { required: r.quantity_required ?? 0, cut: r.pieces_cut ?? 0, machined: r.pieces_machined ?? 0 }]));
}

/** Pieces logged per department for a part (running totals). */
export async function departmentTotals(ctx: SessionContext, partId: string) {
  const { data } = await ctx.supabase.from("production_by_department").select("department, pieces").eq("part_id", partId);
  return new Map((data ?? []).map((r) => [r.department!, r.pieces ?? 0]));
}

/** The user's most recent log in a department, shaped for pre-fill / "Duplicate last". */
export async function lastEntry(ctx: SessionContext, department: string) {
  const { data } = await ctx.supabase
    .from("production_logs")
    .select(LOG_SELECT + ", wo:work_orders!production_logs_organization_id_work_order_id_fkey(number, customer, quantity_ordered, status), pq:parts!production_logs_organization_id_part_id_fkey(quantity)")
    .eq("organization_id", ctx.org.id)
    .eq("user_id", ctx.userId)
    .eq("department", department)
    .is("deleted_at", null)
    .order("logged_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const r = normalizeLog(data as unknown as RawLogRow) as LogRow & { wo: { number: string; customer: string | null; quantity_ordered: number; status: string } | null; pq: { quantity: number | null } | null };
  if (!r.wo || !r.parts || r.wo.status === "completed" || r.wo.status === "cancelled") return null;
  const c = r.cut_details;
  const s = (n: number | null) => (n === null || n === undefined ? "" : String(Number(n)));
  return {
    job: {
      partId: r.part_id,
      workOrderId: r.work_order_id,
      workOrderNumber: r.wo.number,
      partNumber: r.parts.part_number,
      partName: r.parts.name,
      customer: r.wo.customer,
      quantity: r.pq?.quantity ?? r.wo.quantity_ordered,
    },
    machineId: r.machine_id,
    setupId: r.setup_id,
    operation: r.operation,
    pieces: r.pieces,
    cut: c
      ? {
          shape: c.shape,
          diameter: s(c.diameter),
          across_flats: s(c.across_flats),
          thickness: s(c.thickness),
          width: s(c.width),
          outer_diameter: s(c.outer_diameter),
          wall: s(c.wall),
          length: s(c.length),
          material_grade: c.material_grade ?? "",
          heat_lot: c.heat_lot ?? "",
        }
      : null,
  };
}

export async function todayLogs(ctx: SessionContext, department: string, mineOnly = true): Promise<LogRow[]> {
  const { localDay, zonedDayStartIso } = await import("@/lib/time/duration");
  const tz = ctx.settings.timezone;
  const today = localDay(new Date().toISOString(), tz);
  return listProductionLogs(ctx, department, { from: today, userId: mineOnly ? ctx.userId : undefined }, 50).then((rows) =>
    rows.filter((r) => r.logged_at >= zonedDayStartIso(today, tz)),
  );
}
