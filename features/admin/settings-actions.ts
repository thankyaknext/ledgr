"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { atLeast } from "@/lib/auth/roles";
import { fail, friendlyDbError, ok, zodFieldErrors, type ActionResult } from "@/lib/server/action-result";

const settingsSchema = z.object({
  orgName: z.string().trim().min(2).max(120).optional(),
  timezone: z.string().refine((tz) => {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "Unknown timezone."),
  week_starts_on: z.coerce.number().int().min(0).max(6),
  geofence_mode: z.enum(["strict", "lenient"]),
  max_accuracy_m: z.coerce.number().min(5, "Use at least 5 m.").max(5000),
  open_entry_limit_hours: z.coerce.number().int().min(1).max(72),
  presence_code_enabled: z.boolean(),
  presence_code_period_s: z.coerce.number().int().min(15).max(120),
  inspection_warn_fraction: z.coerce.number().min(0).max(0.5),
  traveler_enabled: z.boolean(),
  traveler_require_clock_in: z.boolean(),
  traveler_require_heat_lot: z.boolean(),
  traveler_require_carrier: z.boolean(),
  traveler_qr_size_in: z.coerce.number().min(1, "At least 1 inch, so phones can read it.").max(4, "At most 4 inches."),
  departments: z.record(z.string(), z.boolean()),
});

export async function saveSettings(input: unknown): Promise<ActionResult> {
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const ctx = await requireSession("admin");
  const { orgName, departments, ...settings } = parsed.data;
  const { error } = await ctx.supabase.from("org_settings").update(settings).eq("organization_id", ctx.org.id);
  if (error) return fail(friendlyDbError(error));
  for (const [key, enabled] of Object.entries(departments)) {
    const { error: dErr } = await ctx.supabase.from("departments").update({ enabled }).eq("organization_id", ctx.org.id).eq("key", key);
    if (dErr) return fail(friendlyDbError(dErr));
  }
  if (orgName && orgName !== ctx.org.name) {
    if (!atLeast(ctx.role, "owner")) return fail("Only an owner can rename the organization.");
    const { error: oErr } = await ctx.supabase.from("organizations").update({ name: orgName }).eq("id", ctx.org.id);
    if (oErr) return fail(friendlyDbError(oErr));
  }
  revalidatePath("/", "layout");
  return ok(undefined, "Settings saved.");
}
