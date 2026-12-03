"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { fail, friendlyDbError, ok, type ActionResult } from "@/lib/server/action-result";

const schema = z.object({
  machineId: z.string().uuid(),
  status: z.enum(["active", "crashed", "maintenance"]),
  note: z.string().trim().max(500).optional(),
});

export async function setMachineStatus(input: unknown): Promise<ActionResult> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) return fail("Check the form.");
  const ctx = await requireSession();
  const v = parsed.data;
  if (v.status !== "active" && (!v.note || v.note.length < 3)) return fail("Say what happened.");
  const { error } = await ctx.supabase.rpc("set_machine_status", { p_machine: v.machineId, p_status: v.status, p_note: v.note ?? "" });
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/turning", "layout");
  revalidatePath("/dashboard");
  return ok(undefined, v.status === "active" ? "Back to available." : v.status === "crashed" ? "Marked as crashed." : "Marked as down for maintenance.");
}
