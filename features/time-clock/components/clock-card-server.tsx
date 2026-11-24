import type { SessionContext } from "@/lib/auth/session";
import { entryMinutes, localDay, zonedDayStartIso } from "@/lib/time/duration";
import { ClockCard } from "./clock-card";

export async function ClockCardServer({ ctx, compact }: { ctx: SessionContext; compact?: boolean }) {
  const tz = ctx.settings.timezone;
  const today = localDay(new Date().toISOString(), tz);
  const [{ data: entries }, { count: siteCount }] = await Promise.all([
    ctx.supabase
      .from("time_entries")
      .select("id, clock_in_at, clock_out_at, status, sites:sites!time_entries_organization_id_site_id_fkey(name)")
      .eq("organization_id", ctx.org.id)
      .eq("user_id", ctx.userId)
      .or(`clock_out_at.is.null,clock_in_at.gte.${zonedDayStartIso(today, tz)}`)
      .order("clock_in_at", { ascending: false }),
    ctx.supabase.from("sites").select("id", { count: "exact", head: true }).eq("organization_id", ctx.org.id).eq("active", true),
  ]);
  const open = (entries ?? []).find((e) => e.clock_out_at === null) ?? null;
  const closedToday = (entries ?? [])
    .filter((e) => e.clock_out_at !== null && localDay(e.clock_in_at, tz) === today)
    .reduce((sum, e) => sum + entryMinutes(e), 0);
  return (
    <ClockCard
      compact={compact}
      openEntry={open ? { id: open.id, clockInAt: open.clock_in_at, siteName: open.sites?.name ?? null, flagged: open.status === "needs_review" } : null}
      maxAccuracyM={Number(ctx.settings.max_accuracy_m)}
      presenceCodeEnabled={ctx.settings.presence_code_enabled}
      timezone={tz}
      hasSites={(siteCount ?? 0) > 0}
      todayMinutesClosed={closedToday}
    />
  );
}
