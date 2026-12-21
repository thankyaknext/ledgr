import { describe, expect, it } from "vitest";
import { PDFDocument, StandardFonts, degrees } from "pdf-lib";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { nextWorkOrderNumber, parseDate, readFields, type DocKind, type ReadOptions } from "@/features/work-orders/drawing-text";
import { textPages } from "@/features/work-orders/pdf-text";

type T = [text: string, x: number, yFromTop: number, size?: number];
/** Builds a real PDF and reads it back the same way the browser does. */
async function read(texts: T[], kind: DocKind, opt: ReadOptions = {}, rotated = false) {
  const d = await PDFDocument.create();
  const font = await d.embedFont(StandardFonts.Helvetica);
  const p = d.addPage(rotated ? [612, 792] : [792, 612]);
  if (rotated) p.setRotation(degrees(90));
  for (const [t, x, y, size = 8] of texts) {
    if (rotated) p.drawText(t, { x: y, y: x, size, font, rotate: degrees(90) });
    else p.drawText(t, { x, y: 612 - y, size, font });
  }
  const doc = await getDocument({ data: new Uint8Array(await d.save()), verbosity: 0 }).promise;
  return readFields(await textPages(doc), kind, opt);
}

const own = { ownName: "CSR Machine Inc." };

// Laid out like the title blocks on the shop's samples, with made-up details.
const TITLE_BLOCK: T[] = [
  ["REFERENCE: PART #, REV #, PO #, HEAT #", 350, 500, 6],
  ["MATERIAL", 350, 515, 5], ["41XX OR API 5CT AS PER XX-M-101", 385, 515, 7],
  ["HEAT TREAT:", 350, 530, 5],
  ["NORTHWIND TOOLS INC.", 660, 470, 10],
  ["OUTER ADAPTER, 1.5IN BIP", 650, 500, 8],
  ["PART NO.", 640, 520, 6], ["1234L5678", 660, 532, 9],
  ["REVISION", 730, 520, 6], ["0", 775, 522, 14],
  ["WEIGHT (LBS): 12.6772", 690, 545, 5], ["SHEET 1 OF 1", 750, 545, 5],
  ["THE DRAWING AND INFORMATION IN IT IS THE PROPERTY OF NORTHWIND TOOLS INC. IT SHALL NOT BE COPIED", 20, 550, 4],
];

describe("reading a drawing's text", () => {
  it("reads the title block and doesn't mistake marking instructions for values", async () => {
    const r = await read(TITLE_BLOCK, "drawing", own);
    expect(r.hasText).toBe(true);
    expect(r.fields).toEqual({ part_number: "1234L5678", revision: "0", material: "41XX OR API 5CT AS PER XX-M-101", customer: "NORTHWIND TOOLS INC." });
  });

  it("reads the same on a rotated page", async () => {
    const r = await read(TITLE_BLOCK, "drawing", own, true);
    expect(r.fields.part_number).toBe("1234L5678");
    expect(r.fields.revision).toBe("0");
  });

  it("prefers the title block over the revision table and parts list", async () => {
    const r = await read([
      ["REV", 600, 20], ["DESCRIPTION", 640, 20], ["DATE", 730, 20],
      ["A", 602, 32], ["FIRST ISSUE", 640, 32], ["2025-01-02", 730, 32],
      ["ITEM", 40, 60], ["QTY", 80, 60], ["1", 82, 72],
      ["TITLE:", 600, 520], ["TOP SUB", 600, 534, 10],
      ["DWG NO.", 600, 560], ["TS-4410-2", 600, 573, 10], ["REV", 740, 560], ["C", 742, 573, 10],
    ], "drawing", own);
    expect(r.fields).toEqual({ name: "TOP SUB", part_number: "TS-4410-2", revision: "C" });
  });

  it("reads a typed shop header if the drawing has one", async () => {
    const r = await read([["QTY: 6", 50, 30], ["WO#: 1514", 50, 45], ["PO#: M016311-04", 50, 60], ["Material Grade: P110", 550, 30], ["Material Size: 3.5 x 1.75", 550, 45]], "drawing", own);
    expect(r.fields).toEqual({ quantity: "6", number: "1514", po_number: "M016311-04", material: "P110", material_size: "3.5 x 1.75" });
  });

  it("says so when the page is only a picture", async () => {
    expect(await read([], "drawing")).toEqual({ hasText: false, fields: {}, notes: [] });
  });
});

const PO: T[] = [
  ["Northwind Tools Inc.", 40, 40, 14], ["PURCHASE ORDER", 600, 40, 14],
  ["PO Number:", 600, 60], ["M020001-02", 660, 60], ["Order Date:", 600, 72], ["2026-12-01", 660, 72],
  ["Required By:", 600, 84], ["15-Jan-2027", 660, 84],
  ["Vendor:", 40, 100], ["CSR Machine Inc.", 40, 112],
  ["Line", 40, 200], ["Part Number", 90, 200], ["Description", 250, 200], ["Qty", 500, 200], ["Unit Price", 560, 200],
];

describe("reading a purchase order's text", () => {
  it("reads PO number, due date, customer and a single line's quantity", async () => {
    const r = await read([...PO, ["1", 42, 215], ["1234L5678", 90, 215], ["Outer adapter", 250, 215], ["1,200", 500, 215], ["85.00", 560, 215]], "po", own);
    expect(r.fields).toEqual({ po_number: "M020001-02", due_date: "2027-01-15", customer: "Northwind Tools Inc.", quantity: "1200", part_number: "1234L5678" });
    expect(r.notes).toEqual([]);
  });

  const two: T[] = [...PO, ["1", 42, 215], ["1234L5678", 90, 215], ["40", 500, 215], ["2", 42, 230], ["9999L0001", 90, 230], ["75", 500, 230]];
  it("uses the line for the drawing's part when there are several", async () => {
    expect((await read(two, "po", { ...own, partNumber: "9999L0001" })).fields.quantity).toBe("75");
  });
  it("leaves quantity blank rather than guess between lines", async () => {
    const r = await read(two, "po", own);
    expect(r.fields.quantity).toBeUndefined();
    expect(r.notes.join()).toContain("more than one quantity");
  });
  it("warns when the PO doesn't mention the drawing's part", async () => {
    expect((await read(two, "po", { ...own, partNumber: "5555X1" })).notes.join()).toContain("5555X1 isn't on this PO");
  });
  it("never takes our own company as the customer, and prefers customers already in the app", async () => {
    expect((await read([["Vendor: CSR Machine Inc.", 40, 40], ["CSR MACHINE INC.", 40, 60]], "po", own)).fields.customer).toBeUndefined();
    expect((await read(PO, "po", { ...own, knownCustomers: ["Northwind Tools"] })).fields.customer).toBe("Northwind Tools");
  });
});

describe("dates and numbers", () => {
  it("parses clear dates and refuses ones that read two ways", () => {
    expect(parseDate("2026-12-31")).toBe("2026-12-31");
    expect(parseDate("12-May-25")).toBe("2025-05-12");
    expect(parseDate("January 5, 2027")).toBe("2027-01-05");
    expect(parseDate("16/07/2026")).toBe("2026-07-16");
    expect(parseDate("07/16/2026")).toBe("2026-07-16");
    expect(parseDate("03/04/2026")).toBe("ambiguous");
    expect(parseDate("31/02/2026")).toBeNull();
  });
  it("suggests the next work order number", () => {
    expect(nextWorkOrderNumber(["WO-1494", "WO-1539", "TRV-999999"])).toBe("WO-1540");
    expect(nextWorkOrderNumber([])).toBe("");
  });
});
