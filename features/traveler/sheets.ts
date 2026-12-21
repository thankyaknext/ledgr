import "server-only";
import type { SessionContext } from "@/lib/auth/session";
import { travelerLink } from "./qr";
import { stampSheet, type HeaderMode, type SheetHeader } from "./stamp";

export const SHEET_BUCKET = "work-order-sheets";
export const SHEET_MAX_BYTES = 25 * 1024 * 1024;

export type SheetRow = { id: string; file_name: string; size_bytes: number; page_count: number; header_mode: HeaderMode; created_at: string; uploader: string | null };

export async function listSheets(ctx: SessionContext, workOrderId: string): Promise<SheetRow[]> {
  const { data } = await ctx.supabase
    .from("work_order_sheets")
    .select("id, file_name, size_bytes, page_count, header_mode, created_at, profiles!work_order_sheets_uploaded_by_fkey(full_name, email)")
    .eq("organization_id", ctx.org.id)
    .eq("work_order_id", workOrderId)
    .is("deleted_at", null)
    .order("created_at", { ascending: false });
  return (data ?? []).map((r) => ({
    id: r.id,
    file_name: r.file_name,
    size_bytes: r.size_bytes,
    page_count: r.page_count,
    header_mode: r.header_mode as HeaderMode,
    created_at: r.created_at,
    uploader: r.profiles?.full_name || r.profiles?.email || null,
  }));
}

const uniq = (xs: (string | null | undefined)[]) => [...new Set(xs.map((x) => x?.trim()).filter((x): x is string => !!x))].join(" / ");

/** Header values from the work order, its parts, the traveler and the saw logs. Supervisor+ (needs the QR key). */
export async function sheetHeader(ctx: SessionContext, workOrderId: string): Promise<SheetHeader | null> {
  const [{ data: wo }, { data: link }, { data: trav }, { data: heatEv }, { data: cuts }] = await Promise.all([
    ctx.supabase.from("work_orders").select("number, po_number, quantity_ordered, parts(material, material_size)").eq("organization_id", ctx.org.id).eq("id", workOrderId).maybeSingle(),
    ctx.supabase.rpc("traveler_print_link", { p_work_order: workOrderId }),
    ctx.supabase.from("travelers").select("short_id").eq("organization_id", ctx.org.id).eq("work_order_id", workOrderId).maybeSingle(),
    ctx.supabase.from("traveler_events").select("heat_lot").eq("organization_id", ctx.org.id).eq("work_order_id", workOrderId).eq("step", "material_received").not("heat_lot", "is", null).order("occurred_at", { ascending: false }).limit(5),
    ctx.supabase.from("production_logs").select("cut_details(material_grade, heat_lot)").eq("organization_id", ctx.org.id).eq("work_order_id", workOrderId).eq("department", "saw").is("deleted_at", null).order("logged_at", { ascending: false }).limit(50),
  ]);
  if (!wo || !link || !trav) return null;
  const { token } = link as { token: string };
  const cutRows = (cuts ?? []).flatMap((c) => (Array.isArray(c.cut_details) ? c.cut_details : c.cut_details ? [c.cut_details] : []));
  return {
    quantity: String(wo.quantity_ordered),
    workOrder: wo.number,
    poNumber: wo.po_number ?? "",
    materialGrade: uniq(wo.parts.map((p) => p.material)) || uniq(cutRows.map((c) => c.material_grade)),
    materialSize: uniq(wo.parts.map((p) => p.material_size)),
    heatNumber: uniq((heatEv ?? []).map((e) => e.heat_lot)) || uniq(cutRows.map((c) => c.heat_lot)),
    qrLink: travelerLink(trav.short_id, token),
    shortId: trav.short_id,
  };
}

export async function stampedSheet(ctx: SessionContext, workOrderId: string, sheetId: string): Promise<{ bytes: Uint8Array; name: string } | null> {
  const { data: sheet } = await ctx.supabase
    .from("work_order_sheets")
    .select("storage_path, file_name, header_mode")
    .eq("organization_id", ctx.org.id)
    .eq("work_order_id", workOrderId)
    .eq("id", sheetId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!sheet) return null;
  const [header, file] = await Promise.all([sheetHeader(ctx, workOrderId), ctx.supabase.storage.from(SHEET_BUCKET).download(sheet.storage_path)]);
  if (!header || !file.data) return null;
  const bytes = await stampSheet(new Uint8Array(await file.data.arrayBuffer()), header, sheet.header_mode as HeaderMode);
  return { bytes, name: `${header.workOrder} ${sheet.file_name.replace(/\.pdf$/i, "")} (QR).pdf` };
}
