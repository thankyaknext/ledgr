"use client";
/** Browser-side PDF work: read its text, check the top margin, upload it. */
import type { PDFPageProxy } from "pdfjs-dist";
import { createClient } from "@/lib/supabase/client";
import { readFields, type DocKind, type ReadOptions, type ReadResult } from "@/features/work-orders/drawing-text";
import { textPages } from "@/features/work-orders/pdf-text";
import { headerZones } from "./sheet-layout";
import { addWorkOrderSheet } from "./sheet-actions";

const MAX = 25 * 1024 * 1024;
export type Margin = "clear" | "busy" | "unknown";

/** Why a chosen file can't be used, or null. */
export function pdfProblem(f: File): string | null {
  if (f.type !== "application/pdf" && !/\.pdf$/i.test(f.name)) return "Choose a PDF file.";
  if (f.size > MAX) return "The PDF is larger than 25 MB.";
  return null;
}

/** Looks for ink on page 1 where the header and QR go. */
async function topMargin(page: PDFPageProxy): Promise<Margin> {
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: 1000 / base.width });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const g = canvas.getContext("2d", { willReadFrequently: true });
  if (!g) return "unknown";
  await page.render({ canvasContext: g, viewport }).promise;
  for (const z of headerZones(base.width, base.height)) {
    const x = Math.floor(z.x * canvas.width), y = Math.floor(z.y * canvas.height);
    const w = Math.max(1, Math.floor(z.w * canvas.width)), h = Math.max(1, Math.floor(z.h * canvas.height));
    const px = g.getImageData(x, y, w, h).data;
    let dark = 0;
    for (let i = 0; i < px.length; i += 4) if (0.299 * px[i]! + 0.587 * px[i + 1]! + 0.114 * px[i + 2]! < 170) dark++;
    // Scans have speckle; more than ~0.4% dark pixels means something is printed there.
    if (dark / (w * h) > 0.004) return "busy";
  }
  return "clear";
}

/** Reads the PDF on this device; nothing is sent anywhere. Never throws. */
export async function inspectPdf(file: File, kind: DocKind, opt: ReadOptions): Promise<{ opened: boolean; margin: Margin; read: ReadResult }> {
  let read: ReadResult = { hasText: false, fields: {}, notes: [] };
  let margin: Margin = "unknown";
  try {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    try {
      read = readFields(await textPages(doc), kind, opt);
      if (kind === "drawing") margin = await topMargin(await doc.getPage(1)).catch((): Margin => "unknown");
    } finally {
      void doc.destroy();
    }
    return { opened: true, margin, read };
  } catch {
    return { opened: false, margin, read };
  }
}

export async function uploadSheet(o: { orgId: string; workOrderId: string; file: File; headerMode: "margin" | "strip" }) {
  const storagePath = `${o.orgId}/work-orders/${o.workOrderId}/${crypto.randomUUID()}.pdf`;
  const { error } = await createClient().storage.from("work-order-sheets").upload(storagePath, o.file, { contentType: "application/pdf", upsert: false });
  if (error) return { ok: false as const, error: "Upload failed. Check your connection and try again." };
  return addWorkOrderSheet({ workOrderId: o.workOrderId, storagePath, fileName: o.file.name.slice(0, 200), headerMode: o.headerMode });
}
