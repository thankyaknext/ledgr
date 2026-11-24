import "server-only";
import type { SessionContext } from "@/lib/auth/session";
import type { Database } from "@/lib/database.types";

export type TimeEntry = Database["public"]["Tables"]["time_entries"]["Row"];
export type Site = Database["public"]["Tables"]["sites"]["Row"];

export async function getOpenEntry(ctx: SessionContext) {
  const { data } = await ctx.supabase
    .from("time_entries")
    .select("id, clock_in_at, status, flags, sites:sites!time_entries_organization_id_site_id_fkey(name)")
    .eq("organization_id", ctx.org.id)
    .eq("user_id", ctx.userId)
    .is("clock_out_at", null)
    .maybeSingle();
  return data;
}

export async function getMyEntries(ctx: SessionContext, fromIso: string, toIso: string) {
  const { data } = await ctx.supabase
    .from("time_entries")
    .select("id, clock_in_at, clock_out_at, status, flags, correction_reason, sites:sites!time_entries_organization_id_site_id_fkey(name)")
    .eq("organization_id", ctx.org.id)
    .eq("user_id", ctx.userId)
    .gte("clock_in_at", fromIso)
    .lt("clock_in_at", toIso)
    .order("clock_in_at", { ascending: false });
  return data ?? [];
}

export async function getActiveSites(ctx: SessionContext) {
  const { data } = await ctx.supabase
    .from("sites")
    .select("id, name, lat, lng, radius_m, max_accuracy_m, active")
    .eq("organization_id", ctx.org.id)
    .eq("active", true)
    .order("name");
  return (data ?? []).map((s) => ({ ...s, radius_m: Number(s.radius_m), max_accuracy_m: s.max_accuracy_m === null ? null : Number(s.max_accuracy_m) }));
}
