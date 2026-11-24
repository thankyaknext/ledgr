/** Uniform result for server actions consumed by client forms. */
export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export function fail(error: string, fieldErrors?: Record<string, string>): { ok: false; error: string; fieldErrors?: Record<string, string> } {
  return { ok: false, error, fieldErrors };
}

export function ok<T>(data: T, message?: string): { ok: true; data: T; message?: string } {
  return { ok: true, data, message };
}

/** Flatten Zod issues to { field: firstMessage }. */
export function zodFieldErrors(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of issues) {
    const k = i.path.map(String).join(".");
    if (!(k in out)) out[k] = i.message;
  }
  return out;
}

/** Map a Postgres / PostgREST error to a message a shop-floor user can act on. */
export function friendlyDbError(err: { code?: string; message?: string } | null | undefined, fallback = "Could not save. Try again."): string {
  if (!err) return fallback;
  switch (err.code) {
    case "42501":
      return err.message && !err.message.includes("row-level security") ? err.message : "You do not have permission to do that.";
    case "23505":
      return "That already exists.";
    case "23503":
      return "Something this refers to no longer exists. Refresh and try again.";
    case "23514":
    case "P0001":
    case "P0002":
      return err.message && !err.message.includes("violates check constraint") ? err.message : "Some values are not allowed. Check the form.";
    case "PGRST116":
      return "Not found.";
    default:
      return fallback;
  }
}
