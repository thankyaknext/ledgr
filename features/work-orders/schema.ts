import { z } from "zod";

export const WO_STATUSES = ["open", "in_progress", "on_hold", "completed", "cancelled"] as const;
export const WO_STATUS_LABEL: Record<(typeof WO_STATUSES)[number], string> = {
  open: "Open",
  in_progress: "In progress",
  on_hold: "On hold",
  completed: "Completed",
  cancelled: "Cancelled",
};

export const workOrderSchema = z.object({
  id: z.string().uuid().optional(),
  number: z.string().trim().min(1, "Enter the work order number.").max(40),
  customer: z.string().trim().max(120).optional(),
  /** The customer's PO / part order number (the M-number on CSR sheets). */
  po_number: z.string().trim().max(60).optional(),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("").transform(() => undefined)),
  status: z.enum(WO_STATUSES),
  quantity_ordered: z.coerce.number({ message: "Enter the quantity." }).int().min(1, "At least 1.").max(1_000_000),
  notes: z.string().trim().max(2000).optional(),
  /** false = material arrives pre-cut (the traveler skips the saw steps). */
  requires_saw: z.boolean().default(true),
  requires_milling: z.boolean().default(false),
});

export const partSchema = z.object({
  id: z.string().uuid().optional(),
  work_order_id: z.string().uuid(),
  name: z.string().trim().min(1, "Enter the part name.").max(120),
  part_number: z.string().trim().min(1, "Enter the part number.").max(60),
  revision: z.string().trim().max(20).optional(),
  material: z.string().trim().max(80).optional(),
  /** Stock size, e.g. "6.25 RD x 12 ft". */
  material_size: z.string().trim().max(80).optional(),
  operations: z.preprocess(
    (v) => (typeof v === "string" ? v.split(/[,\s]+/).map((s) => s.trim().toUpperCase()).filter(Boolean) : v),
    z.array(z.string().max(20)).max(12, "Up to 12 operations."),
  ),
  quantity: z.preprocess((v) => (v === "" || v === null || v === undefined ? undefined : Number(v)), z.number().int().min(1).max(1_000_000).optional()),
});

/** Values read from an uploaded drawing; only ever written over blanks. */
export const fillBlanksSchema = z.object({
  workOrderId: z.string().uuid(),
  customer: z.string().trim().max(120).optional(),
  po_number: z.string().trim().max(60).optional(),
  revision: z.string().trim().max(20).optional(),
  material: z.string().trim().max(80).optional(),
  material_size: z.string().trim().max(80).optional(),
});
