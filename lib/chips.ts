/**
 * The one place that decides which chip colour a value gets.
 * Screens never pick hues themselves; they ask this map.
 */
import type { Database } from "@/lib/database.types";

type Enums = Database["public"]["Enums"];

export const CHIP_TONES = ["gray", "teal", "green", "blue", "yellow", "orange", "red", "pink", "purple"] as const;
export type ChipTone = (typeof CHIP_TONES)[number];

export interface ChipSpec {
  tone: ChipTone;
  label: string;
}

/** Machine / lathe status. */
export const MACHINE_STATUS: Record<Enums["machine_status"], ChipSpec> = {
  active: { tone: "green", label: "Available" },
  crashed: { tone: "red", label: "Crashed" },
  maintenance: { tone: "orange", label: "Down for maintenance" },
  down: { tone: "orange", label: "Down for maintenance" },
  retired: { tone: "gray", label: "Retired" },
};

/** Inspection results: pass, near the limit, fail. */
export const INSPECTION_RESULT: Record<Enums["inspection_result"], ChipSpec> = {
  pass: { tone: "green", label: "Pass" },
  warn: { tone: "yellow", label: "Near limit" },
  fail: { tone: "red", label: "Out of tolerance" },
};

/** Daily lathe checklist state. */
export const CHECKLIST_STATE = {
  signed: { tone: "green", label: "Checked" },
  not_done: { tone: "gray", label: "Not checked" },
  blocked: { tone: "red", label: "Problem — blocked" },
  cleared: { tone: "teal", label: "Cleared" },
} as const satisfies Record<string, ChipSpec>;

/** Individual checklist answers. */
export const CHECK_ANSWER = {
  ok: { tone: "green", label: "OK" },
  fixed: { tone: "blue", label: "Topped up / Fixed" },
  issue: { tone: "red", label: "Problem" },
} as const satisfies Record<string, ChipSpec>;

/** Time entries. */
export const TIME_STATUS: Record<Enums["time_entry_status"], ChipSpec> = {
  open: { tone: "green", label: "Clocked in" },
  closed: { tone: "gray", label: "Closed" },
  needs_review: { tone: "yellow", label: "Needs review" },
  corrected: { tone: "blue", label: "Corrected" },
};

export const CORRECTION_STATUS: Record<Enums["correction_status"], ChipSpec> = {
  pending: { tone: "yellow", label: "Pending" },
  approved: { tone: "green", label: "Approved" },
  rejected: { tone: "red", label: "Rejected" },
};

/** Work orders. */
export const WORK_ORDER_STATUS: Record<Enums["work_order_status"], ChipSpec> = {
  open: { tone: "teal", label: "Open" },
  in_progress: { tone: "blue", label: "In progress" },
  on_hold: { tone: "yellow", label: "On hold" },
  completed: { tone: "green", label: "Completed" },
  cancelled: { tone: "gray", label: "Cancelled" },
};

export const MAINTENANCE_TYPE: Record<Enums["maintenance_type"], ChipSpec> = {
  scheduled: { tone: "teal", label: "Scheduled" },
  repair: { tone: "red", label: "Repair" },
  inspection: { tone: "blue", label: "Inspection" },
  lubrication: { tone: "yellow", label: "Lubrication" },
};

export const SETUP_STATUS: Record<Enums["setup_status"], ChipSpec> = {
  draft: { tone: "yellow", label: "Draft" },
  final: { tone: "green", label: "Final" },
};

export const ROLE_TONE: Record<Enums["app_role"], ChipTone> = {
  owner: "purple",
  admin: "blue",
  supervisor: "teal",
  operator: "gray",
};

/** Each department keeps one colour everywhere. Unknown departments fall back to gray. */
const DEPARTMENT_TONE: Record<string, ChipTone> = {
  saw: "orange",
  turning: "teal",
  milling: "purple",
  maintenance: "blue",
};
export function departmentTone(key: string): ChipTone {
  return DEPARTMENT_TONE[key] ?? "gray";
}

/** Clock anomaly flags are all "look at this", so one hue. */
export const FLAG_TONE: ChipTone = "orange";
