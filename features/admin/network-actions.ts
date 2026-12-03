"use server";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/session";
import { clientIp } from "@/lib/server/request";
import { fail, friendlyDbError, ok, type ActionResult } from "@/lib/server/action-result";

/** Trust the internet connection this request comes from (the shop's, when used at the shop). */
export async function trustThisConnection(): Promise<ActionResult<{ network: string }>> {
  const ctx = await requireSession("admin");
  const ip = await clientIp();
  if (!ip) return fail("Could not detect this connection's address. Enter it manually instead.");
  return addNetwork(ctx, ip);
}

export async function trustNetwork(value: string): Promise<ActionResult<{ network: string }>> {
  const ctx = await requireSession("admin");
  const v = value.trim();
  if (!/^[0-9a-fA-F:.]+(\/\d{1,3})?$/.test(v)) return fail("Enter an address like 203.0.113.7 or a range like 203.0.113.0/29.");
  return addNetwork(ctx, v);
}

async function addNetwork(ctx: Awaited<ReturnType<typeof requireSession>>, value: string): Promise<ActionResult<{ network: string }>> {
  const { data, error } = await ctx.supabase.rpc("trust_network", { p_org: ctx.org.id, p_value: value });
  if (error || !data) return fail(friendlyDbError(error, "Could not save that address."));
  revalidatePath("/admin/settings");
  return ok({ network: String(data) }, `Trusted ${String(data)}.`);
}

export async function untrustNetwork(network: string): Promise<ActionResult> {
  const ctx = await requireSession("admin");
  const { error } = await ctx.supabase.rpc("untrust_network", { p_org: ctx.org.id, p_value: network });
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/admin/settings");
  return ok(undefined, "Removed.");
}
