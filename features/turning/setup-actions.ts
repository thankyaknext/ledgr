"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { fail, friendlyDbError, ok, zodFieldErrors, type ActionResult } from "@/lib/server/action-result";
import type { Json } from "@/lib/database.types";
import { newSetupSchema, setupFieldsSchema } from "./schema";

export interface LastSetup {
  id: string;
  operation: string;
  version: number;
  machineName: string | null;
  setupDate: string;
  setUpBy: string;
  workOrderNumber: string;
  programName: string | null;
  programRevision: string | null;
  durationMin: number | null;
}

/** "Last setup used" for a part number (any work order), newest finalized first. */
export async function lastSetupsFor(partNumber: string): Promise<LastSetup[]> {
  const ctx = await requireSession();
  const { data } = await ctx.supabase
    .from("setups")
    .select("id, operation, version, setup_date, started_at, ended_at, status, program_name, program_revision, machines:machines!setups_organization_id_machine_id_fkey(name), profiles:profiles!setups_set_up_by_fkey(full_name), work_orders:work_orders!setups_organization_id_work_order_id_fkey(number)")
    .eq("organization_id", ctx.org.id)
    .eq("part_number", partNumber)
    .is("deleted_at", null)
    .order("status", { ascending: false }) // final before draft
    .order("created_at", { ascending: false })
    .limit(5);
  return (data ?? []).map((s) => ({
    id: s.id,
    operation: s.operation,
    version: s.version,
    machineName: s.machines?.name ?? null,
    setupDate: s.setup_date,
    setUpBy: s.profiles?.full_name ?? "Unknown",
    workOrderNumber: s.work_orders?.number ?? "",
    programName: s.program_name,
    programRevision: s.program_revision,
    durationMin: s.started_at && s.ended_at ? Math.round((Date.parse(s.ended_at) - Date.parse(s.started_at)) / 60000) : null,
  }));
}

export async function startBlankSetup(input: unknown): Promise<ActionResult<{ id: string }>> {
  const parsed = newSetupSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const ctx = await requireSession();
  if (!ctx.myDepartments.includes("turning")) return fail("You are not assigned to Turning.");
  const v = parsed.data;
  const { data, error } = await ctx.supabase
    .from("setups")
    .insert({
      organization_id: ctx.org.id,
      work_order_id: v.workOrderId,
      part_id: v.partId,
      machine_id: v.machineId ?? null,
      operation: v.operation,
      part_number: "", // set by trigger from the part
      set_up_by: ctx.userId,
      started_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error || !data) return fail(friendlyDbError(error));
  revalidatePath("/turning/setups");
  return ok({ id: data.id });
}

export async function reuseSetup(sourceId: string, workOrderId: string, partId: string, machineId?: string): Promise<ActionResult<{ id: string }>> {
  const ctx = await requireSession();
  if (!ctx.myDepartments.includes("turning")) return fail("You are not assigned to Turning.");
  const ids = z.array(z.string().uuid()).safeParse([sourceId, workOrderId, partId]);
  if (!ids.success) return fail("Choose the job first.");
  const { data, error } = await ctx.supabase.rpc("clone_setup", {
    p_setup: sourceId,
    p_work_order: workOrderId,
    p_part: partId,
    p_machine: machineId || (undefined as unknown as string),
  });
  if (error || !data) return fail(friendlyDbError(error, "Could not copy that setup."));
  revalidatePath("/turning/setups");
  return ok({ id: data }, "Setup copied. Change only what is different.");
}

export async function saveSetupDraft(id: string, input: unknown): Promise<ActionResult> {
  const parsed = setupFieldsSchema.safeParse(input);
  if (!parsed.success) return fail("Check the highlighted fields.", zodFieldErrors(parsed.error.issues));
  const ctx = await requireSession();
  const v = parsed.data;
  const { error } = await ctx.supabase
    .from("setups")
    .update({ ...v, tool_layout: v.tool_layout.filter((r) => r.station || r.tool || r.offset) as unknown as NonNullable<Json> })
    .eq("id", id)
    .eq("status", "draft");
  if (error) return fail(friendlyDbError(error));
  revalidatePath(`/turning/setups/${id}`);
  return ok(undefined, "Draft saved.");
}

export async function markSetupEnded(id: string): Promise<ActionResult> {
  const ctx = await requireSession();
  const { error } = await ctx.supabase.from("setups").update({ ended_at: new Date().toISOString() }).eq("id", id).eq("status", "draft");
  if (error) return fail(friendlyDbError(error));
  revalidatePath(`/turning/setups/${id}`);
  return ok(undefined, "Setup time stopped.");
}

export async function finalizeSetup(id: string, input: unknown): Promise<ActionResult> {
  const saved = await saveSetupDraft(id, input);
  if (!saved.ok) return saved;
  const ctx = await requireSession();
  const { data: s } = await ctx.supabase.from("setups").select("ended_at").eq("id", id).single();
  const { error } = await ctx.supabase
    .from("setups")
    .update({ status: "final", ended_at: s?.ended_at ?? new Date().toISOString() })
    .eq("id", id)
    .eq("status", "draft");
  if (error) return fail(friendlyDbError(error));
  revalidatePath("/turning/setups", "layout");
  return ok(undefined, "Setup finalized. It can no longer be edited, only reused.");
}

export async function addSetupPhoto(setupId: string, storagePath: string, caption?: string): Promise<ActionResult> {
  const ctx = await requireSession();
  if (!storagePath.startsWith(`${ctx.org.id}/`)) return fail("Invalid upload.");
  const { error } = await ctx.supabase.from("setup_photos").insert({
    organization_id: ctx.org.id,
    setup_id: setupId,
    storage_path: storagePath,
    caption: caption?.slice(0, 200) || null,
    uploaded_by: ctx.userId,
  });
  if (error) {
    await ctx.supabase.storage.from("shop-photos").remove([storagePath]);
    return fail(friendlyDbError(error, "Could not attach the photo. Photos can only be added to draft setups."));
  }
  revalidatePath(`/turning/setups/${setupId}`);
  return ok(undefined, "Photo added.");
}

export async function removeSetupPhoto(photoId: string): Promise<ActionResult> {
  const ctx = await requireSession();
  const { data: photo } = await ctx.supabase.from("setup_photos").select("storage_path, setup_id").eq("id", photoId).single();
  if (!photo) return fail("Photo not found.");
  const { error } = await ctx.supabase.from("setup_photos").delete().eq("id", photoId);
  if (error) return fail(friendlyDbError(error));
  await ctx.supabase.storage.from("shop-photos").remove([photo.storage_path]);
  revalidatePath(`/turning/setups/${photo.setup_id}`);
  return ok(undefined, "Photo removed.");
}
