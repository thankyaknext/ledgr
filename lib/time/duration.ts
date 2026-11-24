import { formatInTimeZone } from "date-fns-tz";

export interface EntryLike {
  clock_in_at: string;
  clock_out_at: string | null;
}

export function entryMinutes(e: EntryLike, nowMs: number = Date.now()): number {
  const start = Date.parse(e.clock_in_at);
  const end = e.clock_out_at ? Date.parse(e.clock_out_at) : nowMs;
  return Math.max(0, Math.round((end - start) / 60_000));
}

export function formatMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

export function formatHoursDecimal(min: number): string {
  return (min / 60).toFixed(2);
}

/** yyyy-MM-dd of the instant in the organization's timezone. Entries count on their clock-in day. */
export function localDay(iso: string, tz: string): string {
  return formatInTimeZone(new Date(iso), tz, "yyyy-MM-dd");
}

/** Sum minutes per local day. */
export function dailyTotals(entries: EntryLike[], tz: string, nowMs: number = Date.now()): Map<string, number> {
  const out = new Map<string, number>();
  for (const e of entries) {
    const day = localDay(e.clock_in_at, tz);
    out.set(day, (out.get(day) ?? 0) + entryMinutes(e, nowMs));
  }
  return out;
}

/** Start (yyyy-MM-dd) of the week containing `day`, weeks starting on `weekStartsOn` (0 = Sunday). */
export function weekStart(day: string, weekStartsOn: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  const diff = (date.getUTCDay() - weekStartsOn + 7) % 7;
  date.setUTCDate(date.getUTCDate() - diff);
  return date.toISOString().slice(0, 10);
}

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d + n));
  return date.toISOString().slice(0, 10);
}

/** UTC ISO instant for local midnight of `day` in `tz`. */
export function zonedDayStartIso(day: string, tz: string): string {
  // Find the offset at noon that day (avoids DST edge at midnight), then apply.
  const noonUtc = new Date(`${day}T12:00:00Z`);
  const offset = formatInTimeZone(noonUtc, tz, "xxx"); // e.g. -07:00
  return new Date(`${day}T00:00:00${offset}`).toISOString();
}

/** ISO instant -> "yyyy-MM-ddTHH:mm" in tz, for <input type="datetime-local">. */
export function toLocalInput(iso: string | null | undefined, tz: string): string {
  if (!iso) return "";
  return formatInTimeZone(new Date(iso), tz, "yyyy-MM-dd'T'HH:mm");
}
