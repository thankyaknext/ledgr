"use server";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/session";
import { fail, friendlyDbError, ok, zodFieldErrors, type ActionResult } from "@/lib/server/action-result";
import { siteSchema } from "./site-schema";

export async function saveSite(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = siteSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const ctx = await requireSession("admin");
  const { id, ...values } = parsed.data;
  const row = { ...values, organization_id: ctx.org.id };
  const res = id
    ? await ctx.supabase.from("sites").update(row).eq("id", id).eq("organization_id", ctx.org.id).select("id").single()
    : await ctx.supabase.from("sites").insert(row).select("id").single();
  if (res.error || !res.data) return fail(friendlyDbError(res.error));
  revalidatePath("/admin/sites");
  return ok({ id: res.data.id }, "Site saved.");
}
