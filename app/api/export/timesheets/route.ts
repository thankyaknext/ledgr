import type { NextRequest } from "next/server";
import { getSessionContext } from "@/lib/auth/session";
import { atLeast } from "@/lib/auth/roles";
import { csvResponse, toCsv } from "@/lib/csv";
import { addDays, entryMinutes, formatHoursDecimal, localDay, weekStart, zonedDayStartIso } from "@/lib/time/duration";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const ctx = await getSessionContext();
  if (!ctx) return new Response("Sign in required", { status: 401 });
  const tz = ctx.settings.timezone;
  const sp = request.nextUrl.searchParams;
  const isDate = (v: string | null): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const today = localDay(new Date().toISOString(), tz);
  const from = isDate(sp.get("from")) ? sp.get("from")! : weekStart(today, ctx.settings.week_starts_on);
  const to = isDate(sp.get("to")) ? sp.get("to")! : addDays(from, 6);
  const supervisor = atLeast(ctx.role, "supervisor");
  const mine = sp.get("mine") === "1" || !supervisor;

  let query = ctx.supabase
    .from("time_entries")
    .select("clock_in_at, clock_out_at, status, flags, correction_reason, in_distance_m, in_accuracy_m, user_id, profiles:profiles!time_entries_user_id_fkey(full_name, email), sites:sites!time_entries_organization_id_site_id_fkey(name)")
    .eq("organization_id", ctx.org.id)
    .gte("clock_in_at", zonedDayStartIso(from, tz))
    .lt("clock_in_at", zonedDayStartIso(addDays(to, 1), tz))
    .order("clock_in_at");
  if (mine) query = query.eq("user_id", ctx.userId);
  const { data, error } = await query;
  if (error) return new Response("Export failed", { status: 500 });

  const dt = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz });
  const rows = (data ?? []).map((e) => [
    e.profiles?.full_name ?? "",
    e.profiles?.email ?? "",
    localDay(e.clock_in_at, tz),
    dt.format(new Date(e.clock_in_at)),
    e.clock_out_at ? dt.format(new Date(e.clock_out_at)) : "",
    formatHoursDecimal(entryMinutes(e)),
    e.sites?.name ?? "",
    e.status,
    e.flags.join(" "),
    e.correction_reason ?? "",
  ]);
  const csv = toCsv(["Name", "Email", "Date", "Clock in", "Clock out", "Hours", "Site", "Status", "Flags", "Correction reason"], rows);
  return csvResponse(`timesheets_${from}_to_${to}.csv`, csv);
}
