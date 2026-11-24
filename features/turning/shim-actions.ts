"use server";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/session";
import { fail, friendlyDbError, ok, zodFieldErrors, type ActionResult } from "@/lib/server/action-result";
import type { Json } from "@/lib/database.types";
import { shimLogSchema } from "./schema";

export interface ShimStack {
  id: string;
  location: string;
  items: { thickness: number; quantity: number }[];
  total: number;
  recordedAt: string;
  recordedBy: string;
  workOrderNumber: string | null;
  reason: string | null;
}

/** Most recent stack used with this tool for the same part number (any work order). */
export async function lastShimStack(toolId: string, partNumber: string | null): Promise<ShimStack | null> {
  const ctx = await requireSession();
  let q = ctx.supabase
    .from("shim_logs")
    .select("id, location, items, total_thickness, recorded_at, reason, profiles:profiles!shim_logs_recorded_by_fkey(full_name), parts:parts!shim_logs_organization_id_part_id_fkey!inner(part_number), work_orders:work_orders!shim_logs_organization_id_work_order_id_fkey(number)")
    .eq("organization_id", ctx.org.id)
    .eq("tool_id", toolId)
    .is("deleted_at", null);
  if (partNumber) q = q.eq("parts.part_number", partNumber);
  const { data } = await q.order("recorded_at", { ascending: false }).limit(1).maybeSingle();
  if (!data) return null;
  return {
    id: data.id,
    location: data.location,
    items: (data.items as { thickness: number; quantity: number }[]) ?? [],
    total: Number(data.total_thickness ?? 0),
    recordedAt: data.recorded_at,
    recordedBy: data.profiles?.full_name ?? "",
    workOrderNumber: data.work_orders?.number ?? null,
    reason: data.reason,
  };
}

export async function logShims(input: unknown): Promise<ActionResult> {
  const parsed = shimLogSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const ctx = await requireSession();
  if (!ctx.myDepartments.includes("turning")) return fail("You are not assigned to Turning.");
  const v = parsed.data;
  const { data: existing } = await ctx.supabase.from("shim_logs").select("id").eq("organization_id", ctx.org.id).eq("idempotency_key", v.idempotencyKey).maybeSingle();
  if (existing) return ok(undefined, "Shims saved.");
  const { error } = await ctx.supabase.from("shim_logs").insert({
    organization_id: ctx.org.id,
    machine_id: v.machineId,
    tool_id: v.toolId ?? null,
    setup_id: v.setupId ?? null,
    work_order_id: v.partId ? (v.workOrderId ?? null) : null,
    part_id: v.partId ?? null,
    location: v.location,
    items: v.items as unknown as NonNullable<Json>,
    reason: v.reason || null,
    notes: v.notes || null,
    recorded_by: ctx.userId,
    idempotency_key: v.idempotencyKey,
  });
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/turning/shims");
  return ok(undefined, "Shim stack saved.");
}
