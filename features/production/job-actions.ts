"use server";
import { requireSession } from "@/lib/auth/session";
import type { JobOption } from "./queries";

export async function searchJobs(query: string, includeClosed = false): Promise<JobOption[]> {
  const ctx = await requireSession();
  const { data } = await ctx.supabase.rpc("search_jobs", {
    p_org: ctx.org.id,
    p_query: query.slice(0, 60),
    p_include_closed: includeClosed,
    p_limit: 20,
  });
  return (data ?? []).map((r) => ({
    partId: r.part_id,
    workOrderId: r.work_order_id,
    workOrderNumber: r.work_order_number,
    partNumber: r.part_number,
    partName: r.part_name,
    customer: r.customer,
    quantity: r.quantity,
  }));
}

export interface JobProgress {
  required: number;
  departmentTotal: number;
  cut: number;
  machined: number;
  setups: { id: string; label: string; status: "draft" | "final"; firstRunApproved: boolean }[];
  /** Operations defined on the part (OP1, OP2…) with pieces logged against each. */
  operations: { operation: string; pieces: number }[];
  /** Tight-tolerance check reminder (turning only). */
  checkDue: { everyN: number; since: number; characteristics: string[] } | null;
}

export async function jobProgress(partId: string, department: string): Promise<JobProgress | null> {
  const ctx = await requireSession();
  const [{ data: prog }, { data: dept }, { data: setups }, { data: ops }] = await Promise.all([
    ctx.supabase.from("part_progress").select("*").eq("part_id", partId).maybeSingle(),
    ctx.supabase.from("production_by_department").select("pieces").eq("part_id", partId).eq("department", department).maybeSingle(),
    department === "turning"
      ? ctx.supabase
          .from("setups")
          .select("id, operation, version, status, setup_date, machines:machines!setups_organization_id_machine_id_fkey(name), inspection_records(type, approved_at, deleted_at)")
          .eq("part_id", partId)
          .is("deleted_at", null)
          .order("created_at", { ascending: false })
          .limit(10)
      : Promise.resolve({ data: [] as never[] }),
    ctx.supabase.from("part_operation_progress").select("operation, pieces, seq").eq("part_id", partId).order("seq"),
  ]);
  if (!prog) return null;
  let checkDue: JobProgress["checkDue"] = null;
  if (department === "turning") {
    const { data: part } = await ctx.supabase.from("parts").select("part_number").eq("id", partId).single();
    const { data: chars } = part
      ? await ctx.supabase.from("inspection_characteristics").select("name, check_every_n").eq("part_number", part.part_number).eq("is_tight_tolerance", true).eq("active", true).not("check_every_n", "is", null)
      : { data: [] };
    const everyN = Math.min(...(chars ?? []).map((c) => c.check_every_n ?? Infinity));
    if (Number.isFinite(everyN)) {
      const { data: lastCheck } = await ctx.supabase
        .from("inspection_records")
        .select("inspected_at")
        .eq("part_id", partId)
        .is("deleted_at", null)
        .order("inspected_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      let q = ctx.supabase.from("production_logs").select("pieces").eq("part_id", partId).eq("department", "turning").is("deleted_at", null);
      if (lastCheck) q = q.gt("logged_at", lastCheck.inspected_at);
      const { data: since } = await q;
      const n = (since ?? []).reduce((s, r) => s + r.pieces, 0);
      checkDue = { everyN, since: n, characteristics: (chars ?? []).filter((c) => c.check_every_n === everyN).map((c) => c.name) };
    }
  }
  return {
    operations: (ops ?? []).map((o) => ({ operation: o.operation ?? "", pieces: o.pieces ?? 0 })),
    checkDue,
    required: prog.quantity_required ?? 0,
    departmentTotal: dept?.pieces ?? 0,
    cut: prog.pieces_cut ?? 0,
    machined: prog.pieces_machined ?? 0,
    setups: (setups ?? []).map((s) => ({
      id: s.id,
      label: `${s.operation} v${s.version}${s.machines?.name ? ` · ${s.machines.name}` : ""} · ${s.setup_date}`,
      status: s.status,
      firstRunApproved: s.inspection_records.some((r) => r.type === "first_run" && r.approved_at !== null && r.deleted_at === null),
    })),
  };
}
