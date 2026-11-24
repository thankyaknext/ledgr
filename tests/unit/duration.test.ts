import { describe, expect, it } from "vitest";
import { formatInTimeZone } from "date-fns-tz";
import { addDays, dailyTotals, entryMinutes, formatMinutes, localDay, weekStart, zonedDayStartIso } from "@/lib/time/duration";

const TZ = "America/Edmonton";

describe("time math", () => {
  it("computes minutes for closed and open entries", () => {
    expect(entryMinutes({ clock_in_at: "2026-11-24T14:00:00Z", clock_out_at: "2026-11-24T22:30:00Z" })).toBe(510);
    expect(entryMinutes({ clock_in_at: "2026-11-24T14:00:00Z", clock_out_at: null }, Date.parse("2026-11-24T15:00:00Z"))).toBe(60);
  });
  it("formats minutes", () => {
    expect(formatMinutes(510)).toBe("8h 30m");
    expect(formatMinutes(5)).toBe("0h 05m");
  });
  it("assigns entries to the local (Alberta) day", () => {
    // 2026-11-25T03:00Z is the evening of Nov 24 in Edmonton (UTC-6 or -7 depending on tzdata).
    expect(localDay("2026-11-25T03:00:00Z", TZ)).toBe("2026-11-24");
  });
  it("sums daily totals", () => {
    const totals = dailyTotals(
      [
        { clock_in_at: "2026-11-24T14:00:00Z", clock_out_at: "2026-11-24T18:00:00Z" },
        { clock_in_at: "2026-11-24T19:00:00Z", clock_out_at: "2026-11-24T22:00:00Z" },
        { clock_in_at: "2026-11-25T14:00:00Z", clock_out_at: "2026-11-25T15:00:00Z" },
      ],
      TZ,
    );
    expect(totals.get("2026-11-24")).toBe(420);
    expect(totals.get("2026-11-25")).toBe(60);
  });
  it("finds Monday-start weeks", () => {
    expect(weekStart("2026-11-26", 1)).toBe("2026-11-23"); // Thursday -> Monday
    expect(weekStart("2026-11-23", 1)).toBe("2026-11-23");
    expect(weekStart("2026-11-22", 1)).toBe("2026-11-16"); // Sunday -> previous Monday
    expect(weekStart("2026-11-26", 0)).toBe("2026-11-22");
  });
  it("adds days across months", () => {
    expect(addDays("2026-11-30", 1)).toBe("2026-12-01");
  });
  it("computes local midnight in UTC from the IANA zone (no hard-coded offsets)", () => {
    for (const day of ["2026-01-15", "2026-07-01", "2026-11-24"]) {
      const iso = zonedDayStartIso(day, TZ);
      expect(formatInTimeZone(new Date(iso), TZ, "yyyy-MM-dd HH:mm")).toBe(`${day} 00:00`);
    }
    expect(zonedDayStartIso("2026-01-15", "UTC")).toBe("2026-01-15T00:00:00.000Z");
  });
});
