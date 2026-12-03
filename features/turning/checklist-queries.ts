import "server-only";
import type { SessionContext } from "@/lib/auth/session";
import { localDay } from "@/lib/time/duration";
import type { CheckItem } from "./checklist";

export interface MachineCheckRow {
  id: string;
  machineId: string;
  checkDate: string;
  items: CheckItem[];
  hasIssue: boolean;
  notes: string | null;
  checkedAt: string;
  checkedBy: string;
  /** A reported problem not yet cleared by a supervisor: the lathe may not run. */
  blocked: boolean;
  clearedBy: string | null;
  clearedAt: string | null;
  clearNote: string | null;
}

export function today(ctx: SessionContext): string {
  return localDay(new Date().toISOString(), ctx.settings.timezone);
}

export async function checksForDay(ctx: SessionContext, day: string): Promise<Map<string, MachineCheckRow>> {
  const { data } = await ctx.supabase
    .from("machine_checks")
    .select("id, machine_id, check_date, items, has_issue, notes, checked_at, cleared_at, clear_note, profiles:profiles!machine_checks_checked_by_fkey(full_name), clearer:profiles!machine_checks_cleared_by_fkey(full_name)")
    .eq("organization_id", ctx.org.id)
    .eq("check_date", day);
  return new Map(
    (data ?? []).map((c) => [
      c.machine_id,
      {
        id: c.id,
        machineId: c.machine_id,
        checkDate: c.check_date,
        items: (c.items as unknown as CheckItem[]) ?? [],
        hasIssue: Boolean(c.has_issue),
        notes: c.notes,
        checkedAt: c.checked_at,
        checkedBy: c.profiles?.full_name ?? "Unknown",
        blocked: Boolean(c.has_issue) && !c.cleared_at,
        clearedBy: c.clearer?.full_name ?? null,
        clearedAt: c.cleared_at,
        clearNote: c.clear_note,
      },
    ]),
  );
}
