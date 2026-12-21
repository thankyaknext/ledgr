import { describe, expect, it } from "vitest";
import { PDFDocument, degrees } from "pdf-lib";
import { stampSheet, pdfPageCount, headerZones } from "@/features/traveler/stamp";

const header = {
  quantity: "100",
  workOrder: "WO-1539",
  poNumber: "M016328-01",
  materialGrade: "4145H MOD",
  materialSize: "6.25 RD",
  heatNumber: "",
  qrLink: "https://app.ldgr.ca/t/ABCD2345?k=xxxxxxxxxxxxxxxxxxxxxx",
  shortId: "ABCD2345",
};

async function drawing(pages: number, size: [number, number], rotate = 0) {
  const d = await PDFDocument.create();
  for (let i = 0; i < pages; i++) {
    const p = d.addPage(size);
    p.drawText(`page ${i + 1}`, { x: 50, y: 50 });
    if (rotate) p.setRotation(degrees(rotate));
  }
  return d.save();
}

describe("work order sheet stamping", () => {
  it("keeps page count and page size in margin mode", async () => {
    const out = await stampSheet(await drawing(2, [792, 612]), header, "margin");
    const doc = await PDFDocument.load(out);
    expect(doc.getPageCount()).toBe(2);
    expect(doc.getPage(0).getSize()).toEqual({ width: 792, height: 612 });
    expect(doc.getPage(1).getSize()).toEqual({ width: 792, height: 612 });
  });

  it("adds a band above the drawing in strip mode, scaled to the page", async () => {
    const out = await stampSheet(await drawing(1, [1224, 792]), header, "strip");
    const p = (await PDFDocument.load(out)).getPage(0).getSize();
    expect(p.width).toBe(1224);
    expect(p.height).toBeCloseTo(792 + 88 * (1224 / 792), 3);
  });

  it("handles a rotated first page", async () => {
    const out = await stampSheet(await drawing(1, [612, 792], 90), header, "margin");
    expect((await PDFDocument.load(out)).getPage(0).getSize()).toEqual({ width: 792, height: 612 });
  });

  it("rejects files that aren't PDFs", async () => {
    await expect(pdfPageCount(new TextEncoder().encode("not a pdf"))).rejects.toThrow();
  });

  it("header zones stay inside the top of the page", () => {
    for (const z of headerZones(595, 456)) {
      expect(z.x).toBeGreaterThanOrEqual(0);
      expect(z.x + z.w).toBeLessThanOrEqual(1);
      expect(z.y + z.h).toBeLessThan(0.2);
    }
  });
});
