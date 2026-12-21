import "server-only";
import { PDFDocument, StandardFonts, rgb, degrees, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import { HEADER_LAYOUT } from "./sheet-layout";

export { headerZones } from "./sheet-layout";

/**
 * Adds CSR's header and the traveler QR to page 1 of a customer drawing.
 *
 * The layout copies CSR's handwritten header (see docs/traveler/PLAN.md §9.1):
 *   QTY / WO# / PO# on the left · QR in the gap · (ORIGINAL stamp area left clear)
 *   · Material Grade / Material Size / Heat # on the right.
 *
 * Positions are designed on a letter-landscape page (792 × 612 pt) and scaled
 * to the real page width, so printed "fit to page" on letter the QR is 0.8 in.
 *
 * mode "margin": drawn in the blank top margin; the drawing is untouched and full size.
 * mode "strip":  the page is made taller and the header goes in a band above the drawing,
 *                for drawings with no blank top margin.
 * The uploaded original is never changed; this runs on every print.
 */
export type SheetHeader = {
  quantity: string;
  workOrder: string;
  poNumber: string;
  materialGrade: string;
  materialSize: string;
  heatNumber: string;
  qrLink: string;
  shortId: string;
};

export type HeaderMode = "margin" | "strip";

export async function qrPng(text: string): Promise<Uint8Array> {
  const buf = await QRCode.toBuffer(text, { type: "png", errorCorrectionLevel: "Q", margin: 2, scale: 10, color: { dark: "#000000", light: "#ffffff" } });
  return new Uint8Array(buf);
}

/** Returns the number of pages, or throws if the file isn't a readable PDF. */
export async function pdfPageCount(bytes: Uint8Array): Promise<number> {
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: false, updateMetadata: false });
  return doc.getPageCount();
}

export async function stampSheet(original: Uint8Array, header: SheetHeader, mode: HeaderMode): Promise<Uint8Array> {
  const src = await PDFDocument.load(original, { updateMetadata: false });
  const out = await PDFDocument.create();
  out.setTitle(`${header.workOrder} work order sheet`);
  out.setProducer("LDGR");

  const font = await out.embedFont(StandardFonts.Helvetica);
  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  const qr = await out.embedPng(await qrPng(header.qrLink));

  const count = src.getPageCount();
  // Pages 2+ are copied unchanged.
  const copied = await out.copyPages(src, Array.from({ length: count }, (_, i) => i));

  // Page 1: draw the original as an embedded page so we can control the size and rotation.
  const first = src.getPage(0);
  const rot = ((first.getRotation().angle % 360) + 360) % 360;
  const box = first.getCropBox();
  const [embedded] = await out.embedPages([first], [{ left: box.x, bottom: box.y, right: box.x + box.width, top: box.y + box.height }]);
  const sideways = rot === 90 || rot === 270;
  const W = sideways ? box.height : box.width;
  const H = sideways ? box.width : box.height;
  const s = W / HEADER_LAYOUT.designWidth;
  const band = mode === "strip" ? HEADER_LAYOUT.bandHeight * s : 0;

  const page = out.addPage([W, H + band]);
  // Place the drawing (at full size) at the bottom, honouring the page's /Rotate.
  const place = {
    0: { x: 0, y: 0, rotate: 0 },
    90: { x: 0, y: H, rotate: -90 },
    180: { x: W, y: H, rotate: 180 },
    270: { x: W, y: 0, rotate: 90 },
  }[rot as 0 | 90 | 180 | 270] ?? { x: 0, y: 0, rotate: 0 };
  page.drawPage(embedded!, { x: place.x, y: place.y, width: box.width, height: box.height, rotate: degrees(place.rotate) });

  if (mode === "strip") {
    page.drawLine({ start: { x: 0, y: H }, end: { x: W, y: H }, thickness: 0.5 * s, color: rgb(0.6, 0.6, 0.6) });
  }
  drawHeader(page, { s, top: H + band, font, bold, header, qr });

  for (const p of copied.slice(1)) out.addPage(p);
  return out.save();
}

function drawHeader(
  page: PDFPage,
  o: { s: number; top: number; font: PDFFont; bold: PDFFont; header: SheetHeader; qr: Awaited<ReturnType<PDFDocument["embedPng"]>> },
) {
  const { s, top, font, bold, header } = o;
  const L = HEADER_LAYOUT;
  const black = rgb(0, 0, 0);
  const y = (fromTop: number) => top - fromTop * s;

  const block = (x: number, labelW: number, lineTo: number, rows: [string, string][]) => {
    rows.forEach(([label, value], i) => {
      const base = L.baselines[i]!;
      page.drawText(label, { x: x * s, y: y(base), size: 9.5 * s, font, color: black });
      const vx = (x + labelW + 4) * s;
      const maxW = (lineTo - x - labelW - 6) * s;
      page.drawText(fit(value, bold, 11 * s, maxW), { x: vx, y: y(base), size: 11 * s, font: bold, color: black });
      page.drawLine({ start: { x: vx - 2 * s, y: y(base + 2.5) }, end: { x: lineTo * s, y: y(base + 2.5) }, thickness: 0.6 * s, color: black });
    });
  };

  block(L.left.x, L.left.labelW, L.left.lineTo, [
    ["QTY:", header.quantity],
    ["WO#:", header.workOrder],
    ["PO#:", header.poNumber],
  ]);
  block(L.right.x, L.right.labelW, L.right.lineTo, [
    ["Material Grade:", header.materialGrade],
    ["Material Size:", header.materialSize],
    ["Heat #:", header.heatNumber],
  ]);

  // QR with a white quiet zone (only behind the code itself).
  const q = L.qr.size * s;
  const qx = L.qr.x * s;
  const qy = y(L.qr.top) - q;
  page.drawRectangle({ x: qx, y: qy, width: q, height: q, color: rgb(1, 1, 1) });
  page.drawImage(o.qr, { x: qx, y: qy, width: q, height: q });
  page.drawText("Scan to update", { x: qx + q + 4 * s, y: qy + q - 14 * s, size: 6.5 * s, font, color: black });
  page.drawText("the traveler", { x: qx + q + 4 * s, y: qy + q - 22 * s, size: 6.5 * s, font, color: black });
  page.drawText(header.shortId, { x: qx + q + 4 * s, y: qy + 6 * s, size: 8 * s, font: bold, color: black });
}

/** Shortens text with "…" so it fits; WinAnsi-only characters (standard fonts). */
function fit(text: string, font: PDFFont, size: number, maxW: number): string {
  let t = text.replace(/[^\x20-\x7E\u00A0-\u00FF]/g, "?");
  if (font.widthOfTextAtSize(t, size) <= maxW) return t;
  while (t.length > 1 && font.widthOfTextAtSize(t + "...", size) > maxW) t = t.slice(0, -1);
  return t + "...";
}
