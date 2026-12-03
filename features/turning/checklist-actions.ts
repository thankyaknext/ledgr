"use server";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/session";
import { fail, friendlyDbError, ok, zodFieldErrors, type ActionResult } from "@/lib/server/action-result";
import type { Json } from "@/lib/database.types";
import { LATHE_CHECKS, checklistSchema } from "./checklist";

export async function signOffChecklist(input: unknown): Promise<ActionResult> {
  const parsed = checklistSchema.safeParse(input);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Check the form.", zodFieldErrors(parsed.error.issues));
  const ctx = await requireSession();
  if (!ctx.myDepartments.includes("turning")) return fail("You are not assigned to Turning.");
  const v = parsed.data;
  const { data: dup } = await ctx.supabase.from("machine_checks").select("id").eq("organization_id", ctx.org.id).eq("idempotency_key", v.idempotencyKey).maybeSingle();
  if (dup) return ok(undefined, "Checklist signed.");
  const items = LATHE_CHECKS.map((c) => ({ key: c.key, label: c.label, status: v.answers[c.key]! }));
  const { error } = await ctx.supabase.from("machine_checks").insert({
    organization_id: ctx.org.id,
    machine_id: v.machineId,
    check_date: new Date().toISOString().slice(0, 10), // replaced by the server's local date
    items: items as unknown as NonNullable<Json>,
    notes: v.notes || null,
    checked_by: ctx.userId,
    idempotency_key: v.idempotencyKey,
  });
  if (error) {
    if (error.code === "23505") return fail("This machine was already checked today. See the daily sheet.");
    return fail(friendlyDbError(error, "Could not sign the checklist. Try again."));
  }
  revalidatePath("/turning", "layout");
  revalidatePath("/dashboard");
  const issues = items.filter((i) => i.status === "issue").length;
  return ok(undefined, issues ? `Checklist signed with ${issues} problem${issues === 1 ? "" : "s"} reported. Tell your supervisor.` : "Checklist signed. Machine is ready to run.");
}
