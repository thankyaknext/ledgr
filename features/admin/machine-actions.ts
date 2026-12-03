"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { fail, friendlyDbError, ok, zodFieldErrors, type ActionResult } from "@/lib/server/action-result";

const machineSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Enter a name.").max(80),
  department: z.string().min(1, "Choose a department."),
  machine_type: z.string().trim().max(120).optional(),
  status: z.enum(["active", "crashed", "maintenance", "retired"]),
  notes: z.string().trim().max(1000).optional(),
});

export async function saveMachine(input: unknown): Promise<ActionResult> {
  const parsed = machineSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const ctx = await requireSession("admin");
  const { id, ...v } = parsed.data;
  const row = { ...v, machine_type: v.machine_type || null, notes: v.notes || null, organization_id: ctx.org.id };
  const res = id ? await ctx.supabase.from("machines").update(row).eq("id", id).eq("organization_id", ctx.org.id) : await ctx.supabase.from("machines").insert(row);
  if (res.error) return fail(res.error.code === "23505" ? "A machine with that name already exists." : friendlyDbError(res.error));
  revalidatePath("/admin/machines");
  return ok(undefined, "Machine saved.");
}
