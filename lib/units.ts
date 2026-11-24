/**
 * Units. v1 shops run imperial (inches); the schema stores a unit per record
 * so metric can be enabled later without migrating data.
 */
export type LengthUnit = "in" | "mm";

export const UNIT_LABEL: Record<LengthUnit, string> = { in: "in", mm: "mm" };

/**
 * Parse a length typed on the shop floor. Accepts decimals ("1.375", "1,375"),
 * fractions ("3/4"), and mixed numbers ("1-3/8", "1 3/8"). Returns null if invalid.
 */
export function parseLength(raw: string): number | null {
  const s = raw.trim().replace(/["”]|in$/i, "").trim().replace(",", ".");
  if (s === "") return null;
  if (/^-?\d*\.?\d+$/.test(s)) return Number(s);
  const mixed = /^(\d+)(?:\s+|-|\s*-\s*)(\d+)\/(\d+)$/.exec(s);
  if (mixed) {
    const [, w, n, d] = mixed;
    if (Number(d) === 0) return null;
    return Number(w) + Number(n) / Number(d);
  }
  const frac = /^(\d+)\/(\d+)$/.exec(s);
  if (frac) {
    const [, n, d] = frac;
    if (Number(d) === 0) return null;
    return Number(n) / Number(d);
  }
  return null;
}

/** Display with sensible precision: up to 4 decimals for inches, 2 for mm, trailing zeros trimmed. */
export function formatLength(value: number | string | null | undefined, unit: LengthUnit = "in"): string {
  if (value === null || value === undefined || value === "") return "—";
  const n = typeof value === "string" ? Number(value) : value;
  if (!Number.isFinite(n)) return "—";
  const digits = unit === "in" ? 4 : 2;
  return `${Number(n.toFixed(digits))} ${UNIT_LABEL[unit]}`;
}

/** Precision-preserving display for inspection values (keeps trailing zeros). */
export function formatMeasure(value: number | string | null | undefined, unit: LengthUnit = "in"): string {
  if (value === null || value === undefined || value === "") return "—";
  const n = typeof value === "string" ? Number(value) : value;
  return `${n.toFixed(unit === "in" ? 4 : 3)}`;
}
