"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { ok, fail, friendlyDbError, type ActionResult } from "@/lib/server/action-result";
import { pdfPageCount } from "./stamp";
import { SHEET_BUCKET, SHEET_MAX_BYTES } from "./sheets";

const addSchema = z.object({
  workOrderId: z.string().uuid(),
  storagePath: z.string().min(10).max(300),
  fileName: z.string().trim().min(1).max(200),
  headerMode: z.enum(["margin", "strip"]),
});

/** Called after the browser has uploaded the PDF to storage. Checks it really is a PDF, then records it. */
export async function addWorkOrderSheet(input: z.input<typeof addSchema>): Promise<ActionResult<{ id: string }>> {
  const ctx = await requireSession("supervisor");
  const parsed = addSchema.safeParse(input);
  if (!parsed.success) return fail("That upload couldn't be saved.");
  const v = parsed.data;
  if (!v.storagePath.startsWith(`${ctx.org.id}/work-orders/${v.workOrderId}/`) || !v.storagePath.endsWith(".pdf")) return fail("That upload couldn't be saved.");

  const file = await ctx.supabase.storage.from(SHEET_BUCKET).download(v.storagePath);
  if (!file.data) return fail("The upload didn't arrive. Try again.");
  if (file.data.size > SHEET_MAX_BYTES) return fail("The PDF is larger than 25 MB.");
  let pages: number;
  try {
    pages = await pdfPageCount(new Uint8Array(await file.data.arrayBuffer()));
  } catch {
    return fail("That file isn't a PDF the app can read. If it's password-protected, ask the customer for an unlocked copy.");
  }

  const { data, error } = await ctx.supabase
    .from("work_order_sheets")
    .insert({ organization_id: ctx.org.id, work_order_id: v.workOrderId, storage_path: v.storagePath, file_name: v.fileName, size_bytes: file.data.size, page_count: pages, header_mode: v.headerMode, uploaded_by: ctx.userId })
    .select("id")
    .single();
  if (error || !data) return fail(friendlyDbError(error));
  revalidatePath(`/orders/${v.workOrderId}`);
  return ok({ id: data.id }, "Work order sheet uploaded.");
}

const idSchema = z.object({ workOrderId: z.string().uuid(), sheetId: z.string().uuid() });

export async function setSheetHeaderMode(input: z.input<typeof idSchema> & { headerMode: "margin" | "strip" }): Promise<ActionResult> {
  const ctx = await requireSession("supervisor");
  const p = idSchema.extend({ headerMode: z.enum(["margin", "strip"]) }).safeParse(input);
  if (!p.success) return fail("Couldn't change that.");
  const { error } = await ctx.supabase.from("work_order_sheets").update({ header_mode: p.data.headerMode }).eq("organization_id", ctx.org.id).eq("id", p.data.sheetId);
  if (error) return fail(friendlyDbError(error));
  revalidatePath(`/orders/${p.data.workOrderId}`);
  return ok(undefined, p.data.headerMode === "strip" ? "Header moved to a band above the drawing." : "Header moved into the top margin.");
}

export async function removeWorkOrderSheet(input: z.input<typeof idSchema>): Promise<ActionResult> {
  const ctx = await requireSession("supervisor");
  const p = idSchema.safeParse(input);
  if (!p.success) return fail("Couldn't remove that.");
  const { error } = await ctx.supabase.from("work_order_sheets").update({ deleted_at: new Date().toISOString() }).eq("organization_id", ctx.org.id).eq("id", p.data.sheetId);
  if (error) return fail(friendlyDbError(error));
  revalidatePath(`/orders/${p.data.workOrderId}`);
  return ok(undefined, "Sheet removed.");
}
