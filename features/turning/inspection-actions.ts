"use server";
import { revalidatePath } from "next/cache";
import { requireSession } from "@/lib/auth/session";
import { fail, friendlyDbError, ok, zodFieldErrors, type ActionResult } from "@/lib/server/action-result";
import { evaluate } from "@/lib/tolerance";
import type { Json } from "@/lib/database.types";
import { characteristicSchema, inspectionSchema } from "./schema";

export interface PlanRow {
  id: string;
  balloon: string | null;
  name: string;
  nominal: number;
  lowerTol: number;
  upperTol: number;
  unit: "in" | "mm";
  instrument: string;
  isFirstRun: boolean;
  isTight: boolean;
  everyN: number | null;
}

export async function getPlan(partNumber: string): Promise<PlanRow[]> {
  const ctx = await requireSession();
  const { data } = await ctx.supabase
    .from("inspection_characteristics")
    .select("*")
    .eq("organization_id", ctx.org.id)
    .eq("part_number", partNumber)
    .eq("active", true)
    .order("sort_order");
  return (data ?? []).map((c) => ({
    id: c.id,
    balloon: c.balloon,
    name: c.name,
    nominal: Number(c.nominal),
    lowerTol: Number(c.lower_tol),
    upperTol: Number(c.upper_tol),
    unit: c.unit,
    instrument: c.instrument,
    isFirstRun: c.is_first_run,
    isTight: c.is_tight_tolerance,
    everyN: c.check_every_n,
  }));
}

export async function recordInspection(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = inspectionSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const ctx = await requireSession();
  if (!ctx.myDepartments.includes("turning")) return fail("You are not assigned to Turning.");
  const v = parsed.data;

  // Same rule as the database: a note is required for every out-of-tolerance value.
  const { data: chars } = await ctx.supabase.from("inspection_characteristics").select("id, name, nominal, lower_tol, upper_tol").in("id", v.measurements.map((m) => m.characteristicId));
  const byId = new Map((chars ?? []).map((c) => [c.id, c]));
  const warn = Number(ctx.settings.inspection_warn_fraction);
  const fieldErrors: Record<string, string> = {};
  v.measurements.forEach((m, i) => {
    const c = byId.get(m.characteristicId);
    if (!c) return;
    const r = evaluate(m.measured, { nominal: Number(c.nominal), lowerTol: Number(c.lower_tol), upperTol: Number(c.upper_tol) }, warn);
    if (r === "fail" && (!m.note || m.note.length < 3)) fieldErrors[`measurements.${i}.note`] = `${c.name} is out of tolerance. Add a note about what you did.`;
  });
  if (Object.keys(fieldErrors).length) return fail("Out-of-tolerance values need a note.", fieldErrors);

  const { data, error } = await ctx.supabase.rpc("record_inspection", {
    p_org: ctx.org.id,
    p_type: v.type,
    p_work_order: v.workOrderId,
    p_part: v.partId,
    p_machine: (v.machineId ?? null) as string,
    p_setup: (v.setupId ?? null) as string,
    p_tool: (v.toolId ?? null) as string,
    p_piece_number: v.pieceNumber,
    p_notes: v.notes ?? "",
    p_measurements: v.measurements.map((m) => ({ characteristic_id: m.characteristicId, measured: m.measured, instrument: m.instrument ?? "", note: m.note ?? "" })) as unknown as Json,
    p_idempotency_key: v.idempotencyKey,
  });
  if (error || !data) return fail(friendlyDbError(error, "Could not save the inspection."));
  revalidatePath("/turning/inspection", "layout");
  return ok({ id: data }, "Inspection saved.");
}

export async function acknowledgeMeasurement(id: string): Promise<ActionResult> {
  const ctx = await requireSession("supervisor");
  const { error } = await ctx.supabase.rpc("acknowledge_measurement", { p_measurement: id });
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/turning/inspection", "layout");
  return ok(undefined, "Acknowledged.");
}

export async function approveFirstRun(recordId: string): Promise<ActionResult> {
  const ctx = await requireSession("supervisor");
  const { error } = await ctx.supabase.rpc("approve_first_run", { p_record: recordId });
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/turning", "layout");
  return ok(undefined, "First run approved. Production can go ahead.");
}

export async function saveCharacteristic(input: unknown): Promise<ActionResult> {
  const parsed = characteristicSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const ctx = await requireSession("supervisor");
  const { id, ...v } = parsed.data;
  const row = { ...v, balloon: v.balloon || null, unit: "in" as const, organization_id: ctx.org.id };
  const res = id
    ? await ctx.supabase.from("inspection_characteristics").update(row).eq("id", id).eq("organization_id", ctx.org.id)
    : await ctx.supabase.from("inspection_characteristics").insert(row);
  if (res.error) return fail(friendlyDbError(res.error));
  revalidatePath("/turning/inspection", "layout");
  return ok(undefined, "Characteristic saved.");
}
