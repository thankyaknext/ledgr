"use server";
import { requireSession } from "@/lib/auth/session";
import type { Json } from "@/lib/database.types";

export interface HistoryItem {
  id: number;
  action: string;
  at: string;
  actor: string;
  reason: string | null;
  changes: { field: string; from: Json | undefined; to: Json | undefined }[];
}

const HIDDEN = new Set(["updated_at", "updated_by", "organization_id", "idempotency_key", "created_at"]);

export async function getHistory(table: string, rowId: string): Promise<HistoryItem[] | { error: string }> {
  const ctx = await requireSession();
  if (ctx.role === "operator") return { error: "Only supervisors and admins can view edit history." };
  const { data, error } = await ctx.supabase
    .from("audit_log")
    .select("id, action, created_at, actor_id, reason, old_data, new_data, changed_fields")
    .eq("organization_id", ctx.org.id)
    .eq("table_name", table)
    .eq("row_id", rowId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return { error: "Could not load history." };
  const actorIds = [...new Set((data ?? []).map((d) => d.actor_id).filter((x): x is string => Boolean(x)))];
  const { data: people } = actorIds.length
    ? await ctx.supabase.from("profiles").select("id, full_name, email").in("id", actorIds)
    : { data: [] };
  const name = new Map((people ?? []).map((p) => [p.id, p.full_name || p.email]));
  return (data ?? []).map((d) => {
    const oldD = (d.old_data ?? {}) as Record<string, Json | undefined>;
    const newD = (d.new_data ?? {}) as Record<string, Json | undefined>;
    const fields = (d.changed_fields ?? Object.keys({ ...oldD, ...newD })).filter((f) => !HIDDEN.has(f));
    return {
      id: d.id,
      action: d.action,
      at: d.created_at,
      actor: d.actor_id ? (name.get(d.actor_id) ?? "Unknown") : "System",
      reason: d.reason,
      changes: d.action === "UPDATE" || d.action === "SOFT_DELETE" ? fields.map((f) => ({ field: f, from: oldD[f], to: newD[f] })) : [],
    };
  });
}
