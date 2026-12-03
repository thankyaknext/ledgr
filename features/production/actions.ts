"use server";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/session";
import { fail, friendlyDbError, ok, zodFieldErrors, type ActionResult } from "@/lib/server/action-result";
import { getDepartmentModule } from "@/features/registry";
import { productionLogSchema, updateLogSchema } from "./schema";
import type { Json } from "@/lib/database.types";

export async function createProductionLog(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = productionLogSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const ctx = await requireSession();
  const v = parsed.data;
  if (!ctx.myDepartments.includes(v.department)) return fail("You are not assigned to this department.");
  if (v.department === "saw" && !v.cut) return fail("Enter the raw stock dimensions.");
  const payload = {
    organization_id: ctx.org.id,
    department: v.department,
    work_order_id: v.workOrderId,
    part_id: v.partId,
    machine_id: v.machineId ?? null,
    setup_id: v.setupId ?? null,
    operation: v.operation ?? null,
    pieces: v.pieces,
    notes: v.notes ?? null,
    idempotency_key: v.idempotencyKey,
    cut: v.cut ?? null,
  };
  const { data, error } = await ctx.supabase.rpc("log_production", { p: payload as unknown as Json });
  if (error || !data) return fail(friendlyDbError(error, "Could not save the log. Check your connection and try again."));
  const base = getDepartmentModule(v.department)?.basePath ?? "/";
  revalidatePath(base, "layout");
  revalidatePath(`/orders/${v.workOrderId}`);
  return ok({ id: data }, `Logged ${v.pieces} ${v.pieces === 1 ? "piece" : "pieces"}.`);
}

export async function updateProductionLog(input: unknown): Promise<ActionResult> {
  const parsed = updateLogSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const ctx = await requireSession();
  const v = parsed.data;
  const { error } = await ctx.supabase.rpc("update_production_log", { p_id: v.id, p_pieces: v.pieces, p_notes: v.notes ?? "", p_reason: v.reason });
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/", "layout");
  return ok(undefined, "Log updated. The change is recorded in the history.");
}

export async function deleteProductionLog(id: string, reason: string): Promise<ActionResult> {
  if (!reason || reason.trim().length < 3) return fail("Say why you are deleting this log.");
  const ctx = await requireSession();
  const { error } = await ctx.supabase.rpc("soft_delete_record", { p_table: "production_logs", p_id: id, p_reason: reason.trim() });
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/", "layout");
  return ok(undefined, "Log removed. It can still be seen in the history.");
}
