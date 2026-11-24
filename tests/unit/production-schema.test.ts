import { describe, expect, it } from "vitest";
import { productionLogSchema } from "@/features/production/schema";

const base = {
  department: "cutter",
  workOrderId: "6d64976c-55fe-4822-8b5f-7a46f4698a61",
  partId: "6d64976c-55fe-4822-8b5f-7a46f4698a62",
  pieces: "12",
  idempotencyKey: "6d64976c-55fe-4822-8b5f-7a46f4698a63",
};
const emptyDims = { diameter: "", across_flats: "", thickness: "", width: "", outer_diameter: "", wall: "", length: "" };

describe("production log schema", () => {
  it("accepts a round bar with fractions and ignores the other shapes' empty fields", () => {
    const r = productionLogSchema.safeParse({ ...base, cut: { ...emptyDims, shape: "round", diameter: "7/8", length: "9-1/2", material_grade: "", heat_lot: "" } });
    expect(r.success).toBe(true);
    if (r.success) expect(r.data.cut).toMatchObject({ shape: "round", diameter: 0.875, length: 9.5, thickness: undefined });
  });
  it("requires the fields of the chosen shape", () => {
    const r = productionLogSchema.safeParse({ ...base, cut: { ...emptyDims, shape: "flat", thickness: "0.5", length: "12" } });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.map((i) => i.path.join("."))).toContain("cut.width");
  });
  it("rejects a tube wall thicker than half the OD", () => {
    const r = productionLogSchema.safeParse({ ...base, cut: { ...emptyDims, shape: "tube", outer_diameter: "2", wall: "1", length: "3" } });
    expect(r.success).toBe(false);
  });
  it("rejects zero or fractional pieces", () => {
    expect(productionLogSchema.safeParse({ ...base, pieces: "0" }).success).toBe(false);
    expect(productionLogSchema.safeParse({ ...base, pieces: "1.5" }).success).toBe(false);
  });
});
