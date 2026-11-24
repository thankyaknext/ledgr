"use server";
import { requireSession } from "@/lib/auth/session";

export async function fetchPresenceCode(): Promise<{ code: string; expiresIn: number; period: number } | null> {
  const ctx = await requireSession("supervisor");
  const { data, error } = await ctx.supabase.rpc("current_presence_code", { p_org: ctx.org.id });
  if (error || !data || typeof data !== "object" || Array.isArray(data)) return null;
  const d = data as { code?: string; expires_in?: number; period?: number };
  if (!d.code) return null;
  return { code: d.code, expiresIn: d.expires_in ?? 30, period: d.period ?? 30 };
}
