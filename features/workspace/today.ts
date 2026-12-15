import "server-only";
import type { SessionContext } from "@/lib/auth/session";
import { atLeast } from "@/lib/auth/roles";
import { localDay } from "@/lib/time/duration";

export interface TodaySummary {
  dateLabel: string;
  /** Supervisors and up: how many are clocked in. Others: null. */
  clockedInCount: number | null;
  /** The signed-in person's own open entry, if any. */
  myClockInAt: string | null;
  /** Lathes (null when the shop has no turning machines). */
  lathes: { checked: number; available: number; problems: number } | null;
}

/** Read-only numbers for the Today strip. Uses only what RLS already lets this person read. */
export async function todaySummary(ctx: SessionContext): Promise<TodaySummary> {
  const tz = ctx.settings.timezone;
  const today = localDay(new Date().toISOString(), tz);
  const supervisor = atLeast(ctx.role, "supervisor");
  const [mine, crowd, machines, checks] = await Promise.all([
    ctx.supabase.from("time_entries").select("clock_in_at").eq("organization_id", ctx.org.id).eq("user_id", ctx.userId).is("clock_out_at", null).maybeSingle(),
    supervisor
      ? ctx.supabase.from("time_entries").select("id", { count: "exact", head: true }).eq("organization_id", ctx.org.id).is("clock_out_at", null)
      : Promise.resolve(null),
    ctx.supabase.from("machines").select("id, status").eq("organization_id", ctx.org.id).eq("department", "turning").neq("status", "retired"),
    ctx.supabase.from("machine_checks").select("machine_id, has_issue, cleared_at").eq("organization_id", ctx.org.id).eq("check_date", today),
  ]);
  const ms = machines.data ?? [];
  const available = new Set(ms.filter((m) => m.status === "active").map((m) => m.id));
  const cs = checks.data ?? [];
  return {
    dateLabel: new Intl.DateTimeFormat("en-CA", { weekday: "short", month: "short", day: "numeric", timeZone: tz }).format(new Date()),
    clockedInCount: crowd ? (crowd.count ?? 0) : null,
    myClockInAt: mine.data?.clock_in_at ?? null,
    lathes: ms.length
      ? {
          checked: cs.filter((c) => available.has(c.machine_id)).length,
          available: available.size,
          problems: cs.filter((c) => c.has_issue && !c.cleared_at).length,
        }
      : null,
  };
}
