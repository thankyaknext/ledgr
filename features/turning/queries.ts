import "server-only";
import type { SessionContext } from "@/lib/auth/session";
import type { Database } from "@/lib/database.types";

export type ToolRow = Database["public"]["Tables"]["tools"]["Row"];
export type ChangeStat = Database["public"]["Views"]["insert_change_stats"]["Row"];
export type LifeStat = Database["public"]["Views"]["tool_life_stats"]["Row"];

export async function toolsWithStats(ctx: SessionContext) {
  const [{ data: tools }, { data: stats }, { data: current }, { data: machines }] = await Promise.all([
    ctx.supabase.from("tools").select("*").eq("organization_id", ctx.org.id).eq("active", true).order("station"),
    ctx.supabase.from("tool_life_stats").select("*").eq("organization_id", ctx.org.id),
    ctx.supabase.from("insert_change_stats").select("*").eq("organization_id", ctx.org.id).eq("is_current", true),
    ctx.supabase.from("machines").select("id, name, department").eq("organization_id", ctx.org.id).order("name"),
  ]);
  const statBy = new Map((stats ?? []).map((s) => [s.tool_id!, s]));
  const curBy = new Map((current ?? []).map((c) => [c.tool_id!, c]));
  const machineName = new Map((machines ?? []).map((m) => [m.id, m.name]));
  return {
    machines: machines ?? [],
    tools: (tools ?? []).map((t) => ({
      tool: t,
      machineName: t.machine_id ? (machineName.get(t.machine_id) ?? "Unknown machine") : "Any machine",
      stats: statBy.get(t.id) ?? null,
      current: curBy.get(t.id) ?? null,
    })),
  };
}

export type ToolWithStats = Awaited<ReturnType<typeof toolsWithStats>>["tools"][number];
