"use server";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/session";
import { fail, friendlyDbError, ok, zodFieldErrors, type ActionResult } from "@/lib/server/action-result";
import { maintenanceSchema } from "./schema";

export async function logMaintenance(input: unknown): Promise<ActionResult> {
  const parsed = maintenanceSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const ctx = await requireSession();
  if (!ctx.myDepartments.includes("maintenance")) return fail("You are not assigned to Maintenance.");
  const v = parsed.data;
  if (v.photoPath && !v.photoPath.startsWith(`${ctx.org.id}/`)) return fail("Invalid photo.");
  const { data: existing } = await ctx.supabase.from("maintenance_logs").select("id").eq("organization_id", ctx.org.id).eq("idempotency_key", v.idempotencyKey).maybeSingle();
  if (existing) return ok(undefined, "Maintenance logged.");
  const { error } = await ctx.supabase.from("maintenance_logs").insert({
    organization_id: ctx.org.id,
    machine_id: v.machineId,
    performed_on: v.performedOn,
    type: v.type,
    description: v.description,
    downtime_minutes: v.downtimeMinutes,
    photo_path: v.photoPath ?? null,
    technician_id: ctx.userId,
    idempotency_key: v.idempotencyKey,
  });
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/maintenance");
  return ok(undefined, "Maintenance logged.");
}
