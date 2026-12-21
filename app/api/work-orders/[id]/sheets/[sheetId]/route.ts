import { getSessionContext } from "@/lib/auth/session";
import { atLeast } from "@/lib/auth/roles";
import { stampedSheet } from "@/features/traveler/sheets";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f-]{36}$/i;

/** The customer drawing with CSR's header and the traveler QR added. Supervisors only (the QR is a key). */
export async function GET(request: Request, { params }: { params: Promise<{ id: string; sheetId: string }> }) {
  const ctx = await getSessionContext();
  if (!ctx) return new Response("Sign in required", { status: 401 });
  if (!atLeast(ctx.role, "supervisor") || !ctx.settings.traveler_enabled) return new Response("Not allowed", { status: 403 });
  const { id, sheetId } = await params;
  if (!UUID.test(id) || !UUID.test(sheetId)) return new Response("Not found", { status: 404 });
  const out = await stampedSheet(ctx, id, sheetId);
  if (!out) return new Response("Not found", { status: 404 });
  const download = new URL(request.url).searchParams.has("download");
  const safe = out.name.replace(/[^\w .()-]/g, "_");
  return new Response(Buffer.from(out.bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safe}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
