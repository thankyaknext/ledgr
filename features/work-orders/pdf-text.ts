import type { TextPage } from "./drawing-text";

type PdfPage = {
  getViewport(o: { scale: number }): { width: number; height: number; transform: number[] };
  getTextContent(): Promise<{ items: unknown[] }>;
};
type PdfDoc = { numPages: number; getPage(n: number): Promise<PdfPage> };

/** Pulls positioned text out of an open pdf.js document (first pages only: that's where the details are). */
export async function textPages(doc: PdfDoc, maxPages = 5): Promise<TextPage[]> {
  const out: TextPage[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
    const page = await doc.getPage(n);
    const vp = page.getViewport({ scale: 1 });
    const [a, b, c, d, e, f] = vp.transform as [number, number, number, number, number, number];
    const bits: TextPage["bits"] = [];
    for (const raw of (await page.getTextContent()).items) {
      const it = raw as { str?: string; transform?: number[]; width?: number };
      if (!it.str?.trim() || !it.transform) continue;
      const [ta, tb, tc, td, te, tf] = it.transform as [number, number, number, number, number, number];
      // To screen coordinates, including the page's own rotation.
      const dx = a * ta + c * tb, dy = b * ta + d * tb;
      const h = Math.hypot(a * tc + c * td, b * tc + d * td);
      if (Math.abs(dy) > 0.1 * Math.abs(dx) || dx <= 0) continue; // sideways dimension text
      const x = a * te + c * tf + e, base = b * te + d * tf + f;
      bits.push({ text: it.str, x, y: base - h, w: it.width ?? 0, h });
    }
    out.push({ width: vp.width, height: vp.height, bits });
  }
  return out;
}
