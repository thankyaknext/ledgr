import { z } from "zod";

/**
 * Daily pre-run checks for lathes, from the shop's paper sheet.
 * Edit this list to change the checklist; each signed record stores the labels
 * it was signed with, so history stays readable after changes.
 */
export const LATHE_CHECKS = [
  { key: "spindle_oil", label: "Spindle oil", fixedLabel: "Topped up" },
  { key: "hydraulic_oil", label: "Hydraulic oil", fixedLabel: "Topped up" },
  { key: "coolant", label: "Coolant", fixedLabel: "Topped up" },
  { key: "waylube", label: "Way lube", fixedLabel: "Topped up" },
  { key: "conveyor", label: "Conveyor working", fixedLabel: "Fixed" },
  { key: "slides", label: "Check slides", fixedLabel: "Cleaned / fixed" },
  { key: "lights", label: "Lights working", fixedLabel: "Fixed" },
] as const;

export type CheckStatus = "ok" | "fixed" | "issue";
export const CHECK_STATUS_LABEL: Record<CheckStatus, string> = { ok: "OK", fixed: "Topped up / fixed", issue: "Problem" };

export const checklistSchema = z
  .object({
    machineId: z.string().uuid("Choose the machine."),
    answers: z.record(z.string(), z.enum(["ok", "fixed", "issue"])),
    notes: z.string().trim().max(1000).optional(),
    confirmed: z.literal(true, { message: "Confirm that you checked this machine yourself." }),
    idempotencyKey: z.string().uuid(),
  })
  .superRefine((v, ctx) => {
    const missing = LATHE_CHECKS.filter((c) => !v.answers[c.key]);
    if (missing.length) ctx.addIssue({ code: "custom", path: ["answers"], message: `Answer every check (missing: ${missing.map((m) => m.label).join(", ")}).` });
    if (Object.values(v.answers).includes("issue") && (!v.notes || v.notes.length < 3)) {
      ctx.addIssue({ code: "custom", path: ["notes"], message: "Describe the problem so it can be fixed." });
    }
  });

export interface CheckItem {
  key: string;
  label: string;
  status: CheckStatus;
}
