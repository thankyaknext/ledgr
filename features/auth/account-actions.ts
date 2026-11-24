"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { passwordSchema } from "@/lib/validation/auth";
import { fail, friendlyDbError, ok, type ActionResult } from "@/lib/server/action-result";

export async function updateProfileName(name: string): Promise<ActionResult> {
  const parsed = z.string().trim().min(2, "Enter your name.").max(120).safeParse(name);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Enter your name.");
  const ctx = await requireSession();
  const { error } = await ctx.supabase.from("profiles").update({ full_name: parsed.data }).eq("id", ctx.userId);
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/", "layout");
  return ok(undefined, "Name updated.");
}

export async function changePassword(current: string, next: string): Promise<ActionResult> {
  const parsed = passwordSchema.safeParse(next);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Choose a stronger password.");
  const ctx = await requireSession();
  // Re-verify the current password before changing it.
  const { error: reauth } = await ctx.supabase.auth.signInWithPassword({ email: ctx.email, password: current });
  if (reauth) return fail("Your current password is not correct.");
  const { error } = await ctx.supabase.auth.updateUser({ password: parsed.data });
  if (error) return fail(error.code === "same_password" ? "Choose a password different from your current one." : "Could not change the password.");
  return ok(undefined, "Password changed.");
}
