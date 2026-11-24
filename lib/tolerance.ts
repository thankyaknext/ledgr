/**
 * Tolerance evaluation. The database (app.tolerance_result) decides and stores
 * the result; this mirror powers live colouring while the operator types.
 *
 * Limits: lower = nominal + lowerTol, upper = nominal + upperTol (signed offsets).
 *   fail  measured outside [lower, upper]
 *   warn  inside, but within warnFraction x (upper - lower) of either limit
 *   pass  otherwise
 */
export type ToleranceResult = "pass" | "warn" | "fail";

export interface Spec {
  nominal: number;
  lowerTol: number;
  upperTol: number;
}

export function limits(spec: Spec): { lower: number; upper: number; band: number } {
  const lower = round(spec.nominal + spec.lowerTol);
  const upper = round(spec.nominal + spec.upperTol);
  return { lower, upper, band: round(upper - lower) };
}

// Avoid binary floating point noise (e.g. 1.25 - 0.0005).
function round(n: number): number {
  return Math.round(n * 1e9) / 1e9;
}

export function evaluate(measured: number, spec: Spec, warnFraction = 0.1): ToleranceResult {
  const { lower, upper, band } = limits(spec);
  const m = round(measured);
  if (m < lower || m > upper) return "fail";
  const margin = Math.min(round(m - lower), round(upper - m));
  return margin <= round(band * warnFraction) ? "warn" : "pass";
}

export function deviation(measured: number, spec: Spec): number {
  return round(measured - spec.nominal);
}

export function formatTol(spec: Spec, digits = 4): string {
  const f = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(digits)}`;
  if (spec.upperTol === -spec.lowerTol) return `±${spec.upperTol.toFixed(digits)}`;
  return `${f(spec.upperTol)} / ${f(spec.lowerTol)}`;
}
