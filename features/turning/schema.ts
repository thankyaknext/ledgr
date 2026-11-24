import { z } from "zod";
import { parseLength } from "@/lib/units";

export const TOOL_OPS = ["od_rough", "od_finish", "face", "groove", "thread", "bore", "drill", "cut_off", "other"] as const;
export const TOOL_OP_LABEL: Record<(typeof TOOL_OPS)[number], string> = {
  od_rough: "OD rough",
  od_finish: "OD finish",
  face: "Face",
  groove: "Groove",
  thread: "Thread",
  bore: "Bore",
  drill: "Drill",
  cut_off: "Cut-off",
  other: "Other",
};

export const CHANGE_REASONS = ["planned", "worn", "chipped", "broken", "tolerance_drift", "other"] as const;
export const CHANGE_REASON_LABEL: Record<(typeof CHANGE_REASONS)[number], string> = {
  planned: "Planned",
  worn: "Worn",
  chipped: "Chipped",
  broken: "Broken",
  tolerance_drift: "Tolerance drift",
  other: "Other",
};

const optUuid = z.string().uuid().optional().or(z.literal("").transform(() => undefined));
const optLen = z.preprocess(
  (v) => (typeof v === "string" ? (v.trim() === "" ? undefined : (parseLength(v) ?? Number.NaN)) : v),
  z.number().refine((n) => Number.isFinite(n) && n >= 0, "Enter a number like 0.0313 or 1/32.").optional(),
);
const optInt = z.preprocess((v) => (v === "" || v === null || v === undefined ? undefined : Number(v)), z.number().int().min(0).max(1_000_000).optional());

export const insertChangeSchema = z
  .object({
    toolId: z.string().uuid(),
    machineId: optUuid,
    workOrderId: optUuid,
    partId: optUuid,
    kind: z.enum(["new_insert", "index"]),
    insertDesignation: z.string().trim().min(1, "Enter the insert designation.").max(60),
    grade: z.string().trim().max(40).optional(),
    noseRadius: optLen,
    edgeNumber: z.coerce.number().int().min(1),
    edgesTotal: z.coerce.number().int().min(1).max(12),
    reason: z.enum(CHANGE_REASONS),
    piecesOverride: optInt,
    notes: z.string().trim().max(500).optional(),
    idempotencyKey: z.string().uuid(),
  })
  .refine((v) => v.edgeNumber <= v.edgesTotal, { path: ["edgeNumber"], message: "Edge number is higher than the edges on this insert." });

export const toolSchema = z.object({
  id: z.string().uuid().optional(),
  machine_id: optUuid,
  station: z.string().trim().min(1, "Enter the station or tool number.").max(20),
  description: z.string().trim().min(1, "Enter a description.").max(120),
  holder: z.string().trim().max(60).optional(),
  operation: z.enum(TOOL_OPS),
  default_insert: z.string().trim().max(60).optional(),
  edges_per_insert: z.coerce.number().int().min(1).max(12),
  expected_life_pieces: z.preprocess((v) => (v === "" || v === null || v === undefined ? null : Number(v)), z.number().int().min(1).nullable()),
  active: z.boolean(),
});

const optNum = z.preprocess(
  (v) => (typeof v === "string" ? (v.trim() === "" ? null : (parseLength(v) ?? Number.NaN)) : (v ?? null)),
  z.number().refine((n) => Number.isFinite(n) && n >= 0, "Enter a number like 1.375 or 1-3/8.").nullable(),
);

export const toolLayoutRow = z.object({
  station: z.string().trim().max(20),
  tool: z.string().trim().max(120),
  offset: z.string().trim().max(200),
});

export const setupFieldsSchema = z.object({
  machine_id: z.string().uuid().nullable().or(z.literal("").transform(() => null)),
  operation: z.string().trim().min(1, "Enter the operation (e.g. OP10).").max(40),
  chuck: z.string().trim().max(80).nullable(),
  jaw_type: z.string().trim().max(80).nullable(),
  jaw_bore_size: optNum,
  collet: z.string().trim().max(80).nullable(),
  tailstock: z.boolean(),
  steady_rest: z.boolean(),
  workholding_notes: z.string().trim().max(1000).nullable(),
  stick_out: optNum,
  stop_position: z.string().trim().max(120).nullable(),
  program_name: z.string().trim().max(60).nullable(),
  program_revision: z.string().trim().max(20).nullable(),
  tool_layout: z.array(toolLayoutRow).max(40),
  notes: z.string().trim().max(4000).nullable(),
});
export type SetupFields = z.input<typeof setupFieldsSchema>;

export const newSetupSchema = z.object({
  workOrderId: z.string().uuid("Choose the job."),
  partId: z.string().uuid("Choose the job."),
  machineId: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  operation: z.string().trim().min(1).max(40).default("OP10"),
});

export const SHIM_LOCATIONS = ["tool_height", "center_height", "holder", "fixture", "chuck_jaws", "other"] as const;
export const SHIM_LOCATION_LABEL: Record<(typeof SHIM_LOCATIONS)[number], string> = {
  tool_height: "Tool height",
  center_height: "Center height",
  holder: "Holder",
  fixture: "Fixture",
  chuck_jaws: "Chuck jaws",
  other: "Other",
};

export const shimItemSchema = z.object({
  thickness: z.preprocess(
    (v) => (typeof v === "string" ? (v.trim() === "" ? undefined : (parseLength(v) ?? Number.NaN)) : v),
    z.number({ message: "Enter a thickness." }).refine((n) => Number.isFinite(n) && n > 0 && n <= 2, "Thickness must be between 0 and 2 in."),
  ),
  quantity: z.coerce.number().int().min(1, "At least 1.").max(50),
});

export const shimLogSchema = z.object({
  machineId: z.string().uuid("Choose the machine."),
  toolId: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  setupId: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  workOrderId: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  partId: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  location: z.enum(SHIM_LOCATIONS),
  items: z.array(shimItemSchema).min(1, "Add at least one shim.").max(20),
  reason: z.string().trim().max(300).optional(),
  notes: z.string().trim().max(1000).optional(),
  idempotencyKey: z.string().uuid(),
});

/** Sum of thickness x quantity, rounded to 0.0001 in. */
export function stackTotal(items: { thickness: number; quantity: number }[]): number {
  return Math.round(items.reduce((s, i) => s + i.thickness * i.quantity, 0) * 10000) / 10000;
}

export const INSTRUMENTS = ["caliper", "micrometer", "bore gauge", "thread gauge", "thread micrometer", "height gauge", "indicator", "pin gauge", "CMM", "other"] as const;

export const characteristicSchema = z
  .object({
    id: z.string().uuid().optional(),
    part_number: z.string().trim().min(1).max(60),
    balloon: z.string().trim().max(10).optional(),
    name: z.string().trim().min(1, "Enter a name.").max(80),
    nominal: z.coerce.number({ message: "Enter the nominal." }),
    lower_tol: z.coerce.number({ message: "Enter the lower tolerance." }).max(0, "Lower tolerance is zero or negative (e.g. -0.001)."),
    upper_tol: z.coerce.number({ message: "Enter the upper tolerance." }).min(0, "Upper tolerance is zero or positive (e.g. 0.002)."),
    instrument: z.string().trim().min(1).max(40),
    is_first_run: z.boolean(),
    is_tight_tolerance: z.boolean(),
    check_every_n: z.preprocess((v) => (v === "" || v === null || v === undefined ? null : Number(v)), z.number().int().min(1).max(100000).nullable()),
    sort_order: z.coerce.number().int().min(0).max(999),
    active: z.boolean(),
  })
  .refine((v) => v.upper_tol > v.lower_tol, { path: ["upper_tol"], message: "The tolerance band cannot be zero." })
  .refine((v) => v.is_first_run || v.is_tight_tolerance, { path: ["is_first_run"], message: "Mark it first-run, tight-tolerance, or both." });

export const inspectionSchema = z.object({
  type: z.enum(["first_run", "tight_tolerance"]),
  workOrderId: z.string().uuid("Choose the job."),
  partId: z.string().uuid("Choose the job."),
  machineId: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  setupId: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  toolId: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  pieceNumber: z.coerce.number().int().min(1, "Piece number starts at 1.").max(1_000_000),
  notes: z.string().trim().max(1000).optional(),
  measurements: z
    .array(
      z.object({
        characteristicId: z.string().uuid(),
        measured: z.coerce.number({ message: "Enter a measurement." }),
        instrument: z.string().trim().max(40).optional(),
        note: z.string().trim().max(500).optional(),
      }),
    )
    .min(1, "Enter at least one measurement."),
  idempotencyKey: z.string().uuid(),
});
