"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { fail, friendlyDbError, ok, zodFieldErrors, type ActionResult } from "@/lib/server/action-result";
import type { Json } from "@/lib/database.types";
import { insertChangeSchema, toolSchema } from "./schema";

export async function logInsertChange(input: unknown): Promise<ActionResult> {
  const parsed = insertChangeSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const ctx = await requireSession();
  if (!ctx.myDepartments.includes("turning")) return fail("You are not assigned to Turning.");
  const v = parsed.data;
  const { data: existing } = await ctx.supabase.from("insert_changes").select("id").eq("organization_id", ctx.org.id).eq("idempotency_key", v.idempotencyKey).maybeSingle();
  if (existing) return ok(undefined, "Insert change saved.");
  const { data: tool } = await ctx.supabase.from("tools").select("machine_id").eq("id", v.toolId).single();
  const { error } = await ctx.supabase.from("insert_changes").insert({
    organization_id: ctx.org.id,
    tool_id: v.toolId,
    machine_id: v.machineId ?? tool?.machine_id ?? null,
    work_order_id: v.partId ? (v.workOrderId ?? null) : null,
    part_id: v.partId ?? null,
    changed_by: ctx.userId,
    kind: v.kind,
    insert_designation: v.insertDesignation,
    grade: v.grade || null,
    nose_radius: v.noseRadius ?? null,
    edge_number: v.edgeNumber,
    edges_total: v.edgesTotal,
    reason: v.reason,
    pieces_override: v.piecesOverride ?? null,
    notes: v.notes || null,
    idempotency_key: v.idempotencyKey,
  });
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/turning/tools", "layout");
  return ok(undefined, v.kind === "index" ? `Indexed to edge ${v.edgeNumber}.` : "New insert logged.");
}

const overrideSchema = z.object({
  id: z.string().uuid(),
  piecesOverride: z.preprocess((v) => (v === "" || v === null || v === undefined ? null : Number(v)), z.number().int().min(0).max(1_000_000).nullable()),
  reason: z.string().trim().min(3, "Say why you are changing the count.").max(300),
});

export async function setPiecesOverride(input: unknown): Promise<ActionResult> {
  const parsed = overrideSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the form.");
  const ctx = await requireSession();
  const { error } = await ctx.supabase.rpc("update_record", {
    p_table: "insert_changes",
    p_id: parsed.data.id,
    p_changes: { pieces_override: parsed.data.piecesOverride } as Json,
    p_reason: parsed.data.reason,
  });
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/turning/tools", "layout");
  return ok(undefined, "Piece count updated.");
}

export async function saveTool(input: unknown): Promise<ActionResult> {
  const parsed = toolSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const ctx = await requireSession("admin");
  const { id, ...v } = parsed.data;
  const row = { ...v, machine_id: v.machine_id ?? null, holder: v.holder || null, default_insert: v.default_insert || null, organization_id: ctx.org.id };
  const res = id ? await ctx.supabase.from("tools").update(row).eq("id", id).eq("organization_id", ctx.org.id) : await ctx.supabase.from("tools").insert(row);
  if (res.error) return fail(res.error.code === "23505" ? "That station is already used on this machine." : friendlyDbError(res.error));
  revalidatePath("/admin/tools");
  revalidatePath("/turning/tools", "layout");
  return ok(undefined, "Tool saved.");
}
