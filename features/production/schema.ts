import { z } from "zod";
import { parseLength } from "@/lib/units";

const lengthNumber = (label: string) =>
  z
    .number({ message: `Enter ${label}.` })
    .refine((n) => Number.isFinite(n), `Enter ${label} as a number or fraction (e.g. 1.375 or 1-3/8).`)
    .refine((n) => n > 0, `${label[0]!.toUpperCase()}${label.slice(1)} must be more than 0.`)
    .refine((n) => n < 10_000, "That value is too large.");

const toLength = (v: unknown) => (typeof v === "string" ? (v.trim() === "" ? undefined : (parseLength(v) ?? Number.NaN)) : v);

const lengthField = (label: string) => z.preprocess(toLength, lengthNumber(label));

// Zod 4: optionality must live inside the preprocess, which may yield undefined.
const optionalLength = (label: string) => z.preprocess(toLength, lengthNumber(label).optional());

export const SHAPES = ["round", "square", "hex", "flat", "tube"] as const;
export type Shape = (typeof SHAPES)[number];

export const SHAPE_LABEL: Record<Shape, string> = {
  round: "Round bar",
  square: "Square bar",
  hex: "Hex bar",
  flat: "Flat / plate",
  tube: "Tube",
};

/** Which dimension fields each shape needs, in display order. */
export const SHAPE_FIELDS: Record<Shape, { key: "diameter" | "across_flats" | "thickness" | "width" | "outer_diameter" | "wall" | "length"; label: string }[]> = {
  round: [{ key: "diameter", label: "Diameter" }, { key: "length", label: "Length" }],
  square: [{ key: "across_flats", label: "Across flats" }, { key: "length", label: "Length" }],
  hex: [{ key: "across_flats", label: "Across flats" }, { key: "length", label: "Length" }],
  flat: [{ key: "thickness", label: "Thickness" }, { key: "width", label: "Width" }, { key: "length", label: "Length" }],
  tube: [{ key: "outer_diameter", label: "Outer diameter" }, { key: "wall", label: "Wall" }, { key: "length", label: "Length" }],
};

export const cutSchema = z
  .object({
    shape: z.enum(SHAPES),
    unit: z.enum(["in", "mm"]).default("in"),
    diameter: optionalLength("the diameter"),
    across_flats: optionalLength("across flats"),
    thickness: optionalLength("the thickness"),
    width: optionalLength("the width"),
    outer_diameter: optionalLength("the outer diameter"),
    wall: optionalLength("the wall thickness"),
    length: lengthField("the length"),
    material_grade: z.string().trim().max(60).optional(),
    heat_lot: z.string().trim().max(60).optional(),
  })
  .superRefine((v, ctx) => {
    for (const f of SHAPE_FIELDS[v.shape]) {
      if (v[f.key] === undefined) ctx.addIssue({ code: "custom", path: [f.key], message: `Enter the ${f.label.toLowerCase()}.` });
    }
    if (v.shape === "tube" && v.wall !== undefined && v.outer_diameter !== undefined && v.wall * 2 >= v.outer_diameter) {
      ctx.addIssue({ code: "custom", path: ["wall"], message: "Wall must be less than half the outer diameter." });
    }
  })
  .transform((v) => {
    // Keep only the fields that belong to the chosen shape.
    const keep = new Set(SHAPE_FIELDS[v.shape].map((f) => f.key));
    return {
      shape: v.shape,
      unit: v.unit,
      diameter: keep.has("diameter") ? v.diameter : undefined,
      across_flats: keep.has("across_flats") ? v.across_flats : undefined,
      thickness: keep.has("thickness") ? v.thickness : undefined,
      width: keep.has("width") ? v.width : undefined,
      outer_diameter: keep.has("outer_diameter") ? v.outer_diameter : undefined,
      wall: keep.has("wall") ? v.wall : undefined,
      length: v.length,
      material_grade: v.material_grade || undefined,
      heat_lot: v.heat_lot || undefined,
    };
  });

export const productionLogSchema = z.object({
  department: z.string().regex(/^[a-z][a-z0-9_]{1,30}$/),
  workOrderId: z.string().uuid("Choose a work order and part."),
  partId: z.string().uuid("Choose a work order and part."),
  machineId: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  setupId: z.string().uuid().optional().or(z.literal("").transform(() => undefined)),
  operation: z.string().trim().max(20).optional().or(z.literal("").transform(() => undefined)),
  pieces: z.preprocess(
    (v) => (typeof v === "string" ? (v.trim() === "" ? undefined : Number(v)) : v),
    z.number({ message: "Enter how many pieces." }).int("Whole pieces only.").min(1, "At least 1 piece.").max(100_000, "That is a lot of pieces. Check the number."),
  ),
  notes: z.string().trim().max(1000).optional(),
  idempotencyKey: z.string().uuid(),
  cut: cutSchema.optional(),
});
export type ProductionLogInput = z.input<typeof productionLogSchema>;

export const updateLogSchema = z.object({
  id: z.string().uuid(),
  pieces: z.coerce.number().int().min(1).max(100_000),
  notes: z.string().trim().max(1000).optional(),
  reason: z.string().trim().min(3, "Say why you are changing this log.").max(300),
});
