"use server";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/session";

export async function acknowledgePrivacy(): Promise<{ ok: boolean }> {
  const ctx = await requireSession();
  const { error } = await ctx.supabase
    .from("profiles")
    .update({ privacy_ack_at: new Date().toISOString() })
    .eq("id", ctx.userId);
  revalidatePath("/", "layout");
  return { ok: !error };
}
