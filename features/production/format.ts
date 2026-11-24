import { formatLength, type LengthUnit } from "@/lib/units";
import type { LogRow } from "./queries";
import { SHAPE_LABEL } from "./schema";

export function stockSummary(c: NonNullable<LogRow["cut_details"]>): string {
  const u = c.unit as LengthUnit;
  const L = formatLength(c.length, u);
  switch (c.shape) {
    case "round":
      return `Ø${formatLength(c.diameter, u)} × ${L}`;
    case "square":
    case "hex":
      return `${SHAPE_LABEL[c.shape].split(" ")[0]} ${formatLength(c.across_flats, u)} A/F × ${L}`;
    case "flat":
      return `${formatLength(c.thickness, u)} × ${formatLength(c.width, u)} × ${L}`;
    case "tube":
      return `Tube Ø${formatLength(c.outer_diameter, u)} × ${formatLength(c.wall, u)} wall × ${L}`;
  }
}
