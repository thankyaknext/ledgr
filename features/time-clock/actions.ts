"use server";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp, clientUserAgent, hashDeviceId } from "@/lib/server/request";
import { fail, friendlyDbError, ok, zodFieldErrors, type ActionResult } from "@/lib/server/action-result";
import { correctionRequestSchema, correctionSchema, punchSchema, type PunchResult } from "./schema";

/**
 * Clock in / out. The server authenticates the user, then calls the
 * service-role-only RPC that measures distance, applies the accuracy rule,
 * stamps now() and records evidence. The client's view is never trusted.
 */
export async function punch(input: unknown): Promise<PunchResult> {
  const parsed = punchSchema.safeParse(input);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, code: "invalid", message: issue?.path[0] === "presenceCode" ? issue.message : "We could not read your location. Try again." };
  }
  const ctx = await requireSession();
  const { action, reading, deviceId, presenceCode, idempotencyKey } = parsed.data;
  const admin = createAdminClient();
  const args = {
    p_user_id: ctx.userId,
    p_org: ctx.org.id,
    p_action: action,
    p_lat: reading.lat,
    p_lng: reading.lng,
    p_accuracy: reading.accuracy,
    p_altitude: reading.altitude,
    p_altitude_accuracy: reading.altitudeAccuracy,
    p_heading: reading.heading,
    p_speed: reading.speed,
    p_device_hash: hashDeviceId(deviceId),
    p_user_agent: await clientUserAgent(),
    p_ip: await clientIp(),
    p_presence_code: presenceCode ?? null,
    p_idempotency_key: idempotencyKey,
  };
  // Generated RPC arg types omit nullability for SQL params; nulls are valid here.
  const { data, error } = await admin.rpc("clock_punch", args as unknown as Parameters<typeof admin.rpc<"clock_punch">>[1]);
  if (error || !data) {
    console.error("clock_punch failed", error);
    return { ok: false, code: "server", message: "The clock could not be reached. Check your connection and try again." };
  }
  const result = data as unknown as PunchResult;
  if (result.ok) {
    revalidatePath("/dashboard");
    revalidatePath("/clock");
    revalidatePath("/timesheet");
  }
  return result;
}

function toIso(local: string | undefined, tz: string): string | null {
  if (!local) return null;
  // datetime-local inputs are in the organization's timezone.
  const naive = local.length === 16 ? `${local}:00` : local;
  const probe = new Date(`${naive}Z`);
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: tz, timeZoneName: "longOffset" });
  const part = fmt.formatToParts(probe).find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const offset = part === "GMT" ? "+00:00" : part.replace("GMT", "");
  const d = new Date(`${naive}${offset}`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export async function reviewEntry(entryId: string, note?: string): Promise<ActionResult> {
  const ctx = await requireSession("supervisor");
  const { error } = await ctx.supabase.rpc("review_time_entry", { p_entry: entryId, p_note: note ?? undefined });
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/review");
  return ok(undefined, "Marked as reviewed.");
}

export async function correctEntry(input: unknown): Promise<ActionResult> {
  const parsed = correctionSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const ctx = await requireSession("supervisor");
  const tz = ctx.settings.timezone;
  const clockIn = toIso(parsed.data.clockIn, tz);
  const clockOut = toIso(parsed.data.clockOut, tz);
  if (!clockIn) return fail("Enter a valid clock-in time.");
  const { error } = await ctx.supabase.rpc("correct_time_entry", {
    p_entry: parsed.data.entryId,
    p_clock_in: clockIn,
    p_clock_out: clockOut as string,
    p_reason: parsed.data.reason,
  });
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/review");
  revalidatePath("/team");
  return ok(undefined, "Entry corrected. The original values are kept in the audit trail.");
}

export async function requestCorrection(input: unknown): Promise<ActionResult> {
  const parsed = correctionRequestSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const ctx = await requireSession();
  const tz = ctx.settings.timezone;
  const clockIn = toIso(parsed.data.clockIn, tz);
  if (!clockIn) return fail("Enter a valid clock-in time.");
  const { error } = await ctx.supabase.from("time_correction_requests").insert({
    organization_id: ctx.org.id,
    user_id: ctx.userId,
    time_entry_id: parsed.data.entryId ?? null,
    requested_clock_in: clockIn,
    requested_clock_out: toIso(parsed.data.clockOut, tz),
    reason: parsed.data.reason,
  });
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/timesheet");
  return ok(undefined, "Request sent to your supervisor.");
}

export async function decideRequest(requestId: string, approve: boolean, note?: string): Promise<ActionResult> {
  const ctx = await requireSession("supervisor");
  const { error } = await ctx.supabase.rpc("decide_correction_request", { p_request: requestId, p_approve: approve, p_note: note ?? undefined });
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/review");
  return ok(undefined, approve ? "Request approved and applied." : "Request rejected.");
}
