"use server";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/session";
import { fail, friendlyDbError, ok, zodFieldErrors, type ActionResult } from "@/lib/server/action-result";
import { scanSchema } from "./schema";

/**
 * Save one traveler scan. Everything (who, when, permissions, route order,
 * quantities, required fields) is decided again by public.traveler_scan in the
 * database; a repeat of the same client_event_id returns the saved event.
 */
export async function scanTraveler(input: unknown, shortId: string): Promise<ActionResult<{ id: string; duplicate: boolean }>> {
  const parsed = scanSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const ctx = await requireSession();
  const { data, error } = await ctx.supabase.rpc("traveler_scan", { p: parsed.data });
  if (error || !data) return fail(friendlyDbError(error, "Not saved. Check your connection and tap again."));
  const r = data as { id: string; duplicate: boolean };
  revalidatePath(`/t/${shortId}`);
  revalidatePath(`/orders/${parsed.data.work_order_id}`);
  return ok(r, parsed.data.kind === "confirm" ? "Confirmed." : "Saved.");
}

/** Supervisor+: print a new QR. Old printouts stop working (they show "replaced"). Logged in the audit trail. */
export async function replaceTravelerQr(workOrderId: string, shortId: string): Promise<ActionResult> {
  const ctx = await requireSession("supervisor");
  const { error } = await ctx.supabase.rpc("traveler_print_link", { p_work_order: workOrderId, p_rotate: true });
  if (error) return fail(friendlyDbError(error));
  revalidatePath(`/t/${shortId}/print`);
  return ok(undefined, "New QR code made. Print it and throw away the old printouts.");
}
