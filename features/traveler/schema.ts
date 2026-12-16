import { z } from "zod";
import { EVENT_KINDS, TRAVELER_STEPS } from "./route";

const text = (max: number) => z.string().trim().max(max).optional().transform((v) => v || undefined);
const optInt = (max: number) =>
  z.preprocess((v) => (v === "" || v === null || v === undefined ? undefined : Number(v)), z.number({ message: "Enter a whole number." }).int("Enter a whole number.").min(0).max(max).optional());

/** One scan from the traveler page. The database checks everything again and has the final say. */
export const scanSchema = z.object({
  work_order_id: z.string().uuid(),
  step: z.enum(TRAVELER_STEPS),
  kind: z.enum(EVENT_KINDS).default("confirm"),
  quantity: optInt(1_000_000),
  scrap_quantity: optInt(1_000_000),
  machine_id: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  location: text(80),
  material_text: text(200),
  heat_lot: text(80),
  supplier: text(120),
  condition: text(200),
  carrier: text(80),
  tracking_number: text(120),
  ship_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("").transform(() => undefined)),
  comment: text(1000),
  reason: text(1000),
  client_event_id: z.string().min(8).max(80),
  source: z.enum(["traveler_qr", "manual"]).default("manual"),
});
export type ScanInput = z.input<typeof scanSchema>;
