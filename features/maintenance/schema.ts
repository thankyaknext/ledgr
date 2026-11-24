import { z } from "zod";

export const MAINTENANCE_TYPES = ["scheduled", "repair", "inspection", "lubrication"] as const;
export const MAINTENANCE_TYPE_LABEL: Record<(typeof MAINTENANCE_TYPES)[number], string> = {
  scheduled: "Scheduled",
  repair: "Repair",
  inspection: "Inspection",
  lubrication: "Lubrication",
};

export const maintenanceSchema = z.object({
  machineId: z.string().uuid("Choose the machine."),
  performedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date."),
  type: z.enum(MAINTENANCE_TYPES),
  description: z.string().trim().min(3, "Describe what was done.").max(2000),
  downtimeMinutes: z.coerce.number().int().min(0).max(100_000),
  photoPath: z.string().max(300).optional(),
  idempotencyKey: z.string().uuid(),
});
