import type { NextRequest } from "next/server";
import { getSessionContext } from "@/lib/auth/session";
import { csvResponse, toCsv } from "@/lib/csv";
import { listProductionLogs, parseLogFilters } from "@/features/production/queries";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const ctx = await getSessionContext();
  if (!ctx) return new Response("Sign in required", { status: 401 });
  const sp = Object.fromEntries(request.nextUrl.searchParams.entries());
  const dept = /^[a-z_]{2,30}$/.test(sp.dept ?? "") ? sp.dept! : null;
  const rows = await listProductionLogs(ctx, dept, parseLogFilters(sp), 5000);
  const dt = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: ctx.settings.timezone });
  const csv = toCsv(
    ["Logged at", "Department", "Operation", "Work order", "Part number", "Part name", "Machine", "Operator", "Pieces", "Shape", "Diameter", "Across flats", "Thickness", "Width", "Outer diameter", "Wall", "Length", "Unit", "Material grade", "Heat/lot", "Notes"],
    rows.map((r) => [
      dt.format(new Date(r.logged_at)), r.department, r.operation, r.work_orders?.number, r.parts?.part_number, r.parts?.name, r.machines?.name,
      r.profiles?.full_name || r.profiles?.email, r.pieces, r.cut_details?.shape, r.cut_details?.diameter, r.cut_details?.across_flats,
      r.cut_details?.thickness, r.cut_details?.width, r.cut_details?.outer_diameter, r.cut_details?.wall, r.cut_details?.length,
      r.cut_details?.unit, r.cut_details?.material_grade, r.cut_details?.heat_lot, r.notes,
    ]),
  );
  return csvResponse(`production_${dept ?? "all"}_${new Date().toISOString().slice(0, 10)}.csv`, csv);
}
