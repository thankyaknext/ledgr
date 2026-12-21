"use server";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/session";
import { fail, friendlyDbError, ok, zodFieldErrors, type ActionResult } from "@/lib/server/action-result";
import { partSchema, workOrderSchema } from "./schema";

export async function saveWorkOrder(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = workOrderSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const ctx = await requireSession("supervisor");
  const { id, ...v } = parsed.data;
  const row = { ...v, customer: v.customer || null, po_number: v.po_number || null, due_date: v.due_date ?? null, notes: v.notes || null, organization_id: ctx.org.id };
  const res = id
    ? await ctx.supabase.from("work_orders").update(row).eq("id", id).eq("organization_id", ctx.org.id).select("id").single()
    : await ctx.supabase.from("work_orders").insert(row).select("id").single();
  if (res.error || !res.data) {
    return fail(res.error?.code === "23505" ? "A work order with that number already exists." : friendlyDbError(res.error), res.error?.code === "23505" ? { number: "Already used." } : undefined);
  }
  revalidatePath("/orders");
  revalidatePath(`/orders/${res.data.id}`);
  return ok({ id: res.data.id }, "Work order saved.");
}

export async function savePart(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = partSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const ctx = await requireSession("supervisor");
  const { id, ...v } = parsed.data;
  const row = { ...v, operations: [...new Set(v.operations)], revision: v.revision || null, material: v.material || null, material_size: v.material_size || null, quantity: v.quantity ?? null, organization_id: ctx.org.id };
  const res = id
    ? await ctx.supabase.from("parts").update(row).eq("id", id).eq("organization_id", ctx.org.id).select("id").single()
    : await ctx.supabase.from("parts").insert(row).select("id").single();
  if (res.error || !res.data) {
    return fail(res.error?.code === "23505" ? "That part number is already on this work order." : friendlyDbError(res.error));
  }
  revalidatePath(`/orders/${v.work_order_id}`);
  return ok({ id: res.data.id }, "Part saved.");
}
