/**
 * Reads work-order details out of the TEXT inside a PDF (customer drawing or
 * purchase order). No AI and no OCR: a scanned page has no text, so nothing is
 * found on it. Pure functions, no PDF library here, so it can be unit tested.
 *
 * How it works: find a printed label ("PART NO.", "PO #", "QTY"…), then take the
 * value written after it, to its right, or directly under it. A value only counts
 * if it looks right for that field. When unsure the field is left blank: a blank
 * gets typed in, a wrong value can end up on the floor.
 */

/** One piece of text. x/y = top-left corner in page points, y grows downward. */
export type TextBit = { text: string; x: number; y: number; w: number; h: number };
export type TextPage = { width: number; height: number; bits: TextBit[] };
export type DocKind = "drawing" | "po";

export type FieldKey = "number" | "customer" | "po_number" | "quantity" | "due_date" | "part_number" | "revision" | "name" | "material" | "material_size";
export const FIELD_LABEL: Record<FieldKey, string> = {
  number: "Work order #", customer: "Customer", po_number: "PO #", quantity: "Quantity", due_date: "Due date", part_number: "Part number",
  revision: "Revision", name: "Part name", material: "Material", material_size: "Material size",
};
export type FoundFields = Partial<Record<FieldKey, string>>;
export type ReadResult = { hasText: boolean; fields: FoundFields; notes: string[] };

export type ReadOptions = {
  /** Our own company name: it's on every PO as the vendor, so it's never the customer. */
  ownName?: string;
  /** Customers already in the app; matched first. */
  knownCustomers?: string[];
  /** Part number from the drawing: picks the right line on a PO. */
  partNumber?: string;
};

const clean = (s: string) => s.replace(/[\u2010-\u2015]/g, "-").replace(/\s+/g, " ").trim();
const squash = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** Joins the fragments a PDF is made of into runs of text. A wide gap starts a new run (next cell). */
export function joinBits(bits: TextBit[]): TextBit[] {
  const items = bits.filter((b) => b.text.trim() && b.h > 0).sort((a, b) => a.y + a.h - (b.y + b.h) || a.x - b.x);
  const lines: TextBit[][] = [];
  for (const b of items) {
    const base = b.y + b.h;
    const line = lines.find((l) => Math.abs(l[0]!.y + l[0]!.h - base) < 0.3 * Math.min(l[0]!.h, b.h));
    if (line) line.push(b);
    else lines.push([b]);
  }
  const out: TextBit[] = [];
  for (const line of lines) {
    line.sort((a, b) => a.x - b.x);
    let run: TextBit | null = null;
    for (const b of line) {
      const gap = run ? b.x - (run.x + run.w) : 0;
      const sameSize = run && Math.max(run.h, b.h) / Math.min(run.h, b.h) < 1.35;
      if (run && sameSize && gap < 0.8 * b.h && gap > -0.5 * b.h) {
        run.text += (gap > 0.15 * b.h && !/\s$/.test(run.text) && !/^\s/.test(b.text) ? " " : "") + b.text;
        const top = Math.min(run.y, b.y);
        run.h = Math.max(run.y + run.h, b.y + b.h) - top;
        run.y = top;
        run.w = b.x + b.w - run.x;
      } else {
        run = { ...b };
        out.push(run);
      }
    }
  }
  return out.map((r) => ({ ...r, text: clean(r.text) })).filter((r) => r.text);
}

const NUM = String.raw`(?:NO\b\.?|NUMBER\b|NUM\b\.?|#)`;
const LABEL = {
  number: new RegExp(String.raw`\b(?:WORK\s*ORDER|W\.?\s?/?\s?O\.?)\s*${NUM}`, "i"),
  po_number: new RegExp(String.raw`\b(?:PURCHASE\s*ORDER|P\.?\s?/?\s?O\.?)\s*(?:${NUM}|(?=:))`, "i"),
  part_number: new RegExp(String.raw`\b(?:PART\s*${NUM}|P/N\b|PART\s*ID\b)`, "i"),
  drawing_number: new RegExp(String.raw`\b(?:DWG\.?|DRAWING)\s*${NUM}`, "i"),
  revision: /\bREV(?:ISION)?\b\.?(?:\s*(?:NO\b\.?|#))?/i,
  title: /^(?:DRAWING\s*|DWG\.?\s*)?TITLE\b|^PART\s*NAME\b|^DRAWING\s*NAME\b/i,
  description: /^(?:PART\s*)?DESCRIPTION\b/i,
  material_size: /\b(?:MATERIAL|MAT'?L\.?|STOCK)\s*SIZE\b/i,
  material: /\b(?:MATERIAL|MAT'?L)\b\.?(?!\s*(?:SIZE|CERT|TEST|REMOVAL|THICK|HANDL|TRACE|REQ))(?:\s*(?:GRADE|SPEC(?:IFICATION)?)\b\.?)?/i,
  quantity: /\b(?:ORDER(?:ED)?\s*)?(?:QTY|QUANTITY)\b\.?(?:\s*(?:ORD(?:ERED)?|REQ(?:UIRED|'?D)?)\b\.?)?/i,
  due_date: /\b(?:(?:DUE|DELIVERY|REQUIRED|REQUESTED|REQ'?D|PROMISED?|NEED(?:ED)?|SHIP)\s*(?:DATE|BY)|DATE\s*(?:REQUIRED|REQ'?D|DUE))\b/i,
} as const;

/** Text that is a heading of its own, so it can't be somebody else's value. */
const LOOKS_LIKE_LABEL =
  /^(?:(?:PART|DWG\.?|DRAWING|SHEET|ORDER|ITEM|LINE|JOB|HEAT)\s*(?:NO\.?|NUMBER|#|SIZE)|P\.?O\.?\s*(?:NO\.?|NUMBER|#)|REV(?:ISION)?\.?|DATE|NAME|TITLE|DESCRIPTION|MATERIAL|MAT'?L\.?|FINISH|SCALE|WEIGHT|SIZE|SHEET|DRAWN|CHECKED|APPROVED|QTY\.?|QUANTITY|UNIT(?:\s*PRICE)?|UOM|PRICE|AMOUNT|TOTAL|TERMS|BUYER|VENDOR|SUPPLIER|SHIP\s*(?:TO|VIA)|BILL\s*TO|DO\s*NOT\s*SCALE.*|TOLERANCES?.*|UNLESS\s.*|HEAT\s*TREAT.*|COATING.*|N\/?A|NONE|TBD)\s*[:.]?$/i;

type Hit = { value: string; label: TextBit; how: "after" | "right" | "below"; at: TextBit };
type Test = (s: string) => string | null;

/** Every believable value for a label on one page. */
function hits(bits: TextBit[], label: RegExp, test: Test, ways: Hit["how"][] = ["after", "right", "below"]): Hit[] {
  const out: Hit[] = [];
  for (const b of bits) {
    const m = label.exec(b.text);
    if (!m) continue;
    const rest = b.text.slice(m.index + m[0].length);
    const after = rest.replace(/^[\s:.#=-]+/, "");
    if (after) {
      const v = ways.includes("after") ? test(after) : null;
      if (v) out.push({ value: v, label: b, how: "after", at: b });
      continue; // "PART #, REV #, PO #" is an instruction, not a label with a cell
    }
    if (m.index > 0) continue;
    const others = bits.filter((o) => o !== b && !LOOKS_LIKE_LABEL.test(o.text));
    const mid = b.y + b.h / 2;
    if (ways.includes("right")) {
      const r = bits
        .filter((o) => o !== b && o.x >= b.x + b.w - 1 && o.y - 0.3 * o.h <= mid && o.y + 1.3 * o.h >= mid)
        .sort((p, q) => p.x - q.x)[0];
      if (r && !LOOKS_LIKE_LABEL.test(r.text) && r.x - (b.x + b.w) < Math.max(12 * b.h, 60)) {
        const v = test(r.text);
        if (v) { out.push({ value: v, label: b, how: "right", at: r }); continue; }
      }
    }
    if (ways.includes("below")) {
      const u = others
        .filter((o) => o.y >= b.y + 0.7 * b.h && o.y - (b.y + b.h) < 4 * b.h + 4 && o.x < b.x + b.w + 6 * b.h && o.x + o.w > b.x - 2 * b.h)
        .sort((p, q) => p.y - q.y)[0];
      const v = u ? test(u.text) : null;
      if (u && v) out.push({ value: v, label: b, how: "below", at: u });
    }
  }
  return out;
}

const idTest = (minDigits: number): Test => (s) => {
  const t = /^[A-Z0-9][A-Z0-9._/-]{1,39}/i.exec(s)?.[0]?.replace(/[._/-]+$/, "");
  if (!t || t.length < 3 || (t.match(/\d/g) ?? []).length < minDigits) return null;
  if (/^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/.test(t) || /^\d{4}-\d{2}-\d{2}$/.test(t)) return null; // a date
  return t.toUpperCase();
};
const revTest: Test = (s) => {
  const t = /^([A-Z0-9]{1,3})(?=$|[\s,;)])/i.exec(s)?.[1]?.toUpperCase();
  return t && /^(?:\d{1,2}|[A-Z]\d{0,2}|[A-Z]{2})$/.test(t) && !/^(?:BY|NO|OF|TO|OR|IN|IS|ON|AS)$/.test(t) ? t : null;
};
const words = (max: number): Test => (s) => {
  const t = clean(s).replace(/[;,]+$/, "").slice(0, max).trim();
  return t.length >= 2 && /[A-Z0-9]/i.test(t) && !LOOKS_LIKE_LABEL.test(t) ? t : null;
};
const materialTest: Test = (s) => {
  const t = words(80)(s);
  // Real material call-outs name a grade (4140, P110, 41XX…) or a known family.
  return t && (/\d/.test(t) || /\b(?:STEEL|STAINLESS|ALUMIN|BRASS|BRONZE|TITANIUM|INCONEL|MONEL|DELRIN|NYLON|PEEK)/i.test(t)) ? t : null;
};
const qtyTest: Test = (s) => {
  const m = /^(\d{1,3}(?:,\d{3})+|\d{1,6})(?:\.0+)?(?=$|\s*(?:EA|EACH|PCS?|PIECES?|UNITS?)\b)/i.exec(s);
  const n = m ? Number(m[1]!.replace(/,/g, "")) : 0;
  return n > 0 ? String(n) : null;
};

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
/** ISO date, or "ambiguous" for dates like 03/04/2026 that can be read two ways, or null. */
export function parseDate(s: string): string | "ambiguous" | null {
  const iso = (y: number, m: number, d: number) => {
    if (y < 100) y += 2000;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return y >= 2000 && y < 2100 && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? dt.toISOString().slice(0, 10) : null;
  };
  const mon = (t: string) => MONTHS.indexOf(t.slice(0, 3).toUpperCase()) + 1;
  let m: RegExpExecArray | null;
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/.exec(s))) return iso(+m[1]!, +m[2]!, +m[3]!);
  if ((m = /^(\d{1,2})[-\s/.]*([A-Z]{3,9})[-\s/.,]*(\d{4}|\d{2})(?!\d)/i.exec(s)) && mon(m[2]!)) return iso(+m[3]!, mon(m[2]!), +m[1]!);
  if ((m = /^([A-Z]{3,9})\.?\s*(\d{1,2})(?:ST|ND|RD|TH)?[\s,]+(\d{4})/i.exec(s)) && mon(m[1]!)) return iso(+m[3]!, mon(m[1]!), +m[2]!);
  if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})(?!\d)/.exec(s))) {
    const a = +m[1]!, b = +m[2]!, y = +m[3]!;
    if (a === b) return iso(y, a, b);
    if (a > 12) return iso(y, b, a);
    if (b > 12) return iso(y, a, b);
    return "ambiguous";
  }
  return null;
}

const HOW_RANK = { after: 0, right: 1, below: 2 } as const;
/** Drawings: the title block is bottom right, so the hit nearest that corner wins. */
const nearestTitleBlock = (p: TextPage, list: Hit[]) =>
  [...list].sort((a, b) => b.label.y / p.height + b.label.x / p.width - (a.label.y / p.height + a.label.x / p.width))[0]?.value;
/** The value if all hits agree, else nothing. */
const agreed = (list: Hit[]) => (new Set(list.map((h) => h.value)).size === 1 ? list[0]!.value : undefined);

function findCustomer(bits: TextBit[], opt: ReadOptions): string | undefined {
  const own = squash(opt.ownName ?? "").replace(/(?:INC|LTD|CORP|LLC)$/, "");
  const isOwn = (s: string) => own.length > 2 && squash(s).includes(own);
  const all = squash(bits.map((b) => b.text).join(" "));
  const known = (opt.knownCustomers ?? []).filter((c) => squash(c).length >= 5 && !isOwn(c) && all.includes(squash(c)));
  if (known.length > 0) return known.sort((a, b) => b.length - a.length)[0];
  const text = bits.map((b) => b.text).join("\n");
  const prop = /PROPERTY\s+OF\s+([A-Z][A-Z0-9&'., -]{2,60}?(?:\s(?:INC|LTD|CORP|LLC|LIMITED|CORPORATION)\b\.?|(?=\.|\sAND\b|\sIT\b|$)))/i.exec(text)?.[1];
  if (prop && !isOwn(prop) && !/^(?:THE\s+)?(?:CUSTOMER|COMPANY|OWNER|BUYER)\b/i.test(prop)) return clean(prop).replace(/[,\s]+$/, "").slice(0, 120);
  const firms = new Map<string, string>();
  for (const b of bits) {
    if (b.text.length <= 60 && /\S\s+(?:INC|LTD|CORP|LLC|LIMITED|CORPORATION)\b\.?$/i.test(b.text) && !isOwn(b.text)) firms.set(squash(b.text), b.text.replace(/^[^A-Z0-9]+/i, ""));
  }
  return firms.size === 1 ? [...firms.values()][0]!.slice(0, 120) : undefined;
}

/** Quantity on a PO: the line for this part if we know it, otherwise only when there's a single line. */
function poQuantity(bits: TextBit[], partNumber: string | undefined): { value?: string; several?: boolean } {
  const direct = hits(bits, LABEL.quantity, qtyTest, ["after", "right"]);
  if (direct.length > 0) return { value: agreed(direct), several: !agreed(direct) };
  const head = bits.find((b) => LABEL.quantity.exec(b.text)?.[0].length === b.text.replace(/[:\s]+$/, "").length);
  if (!head) return {};
  const column = bits
    .filter((o) => o.y > head.y + 0.5 * head.h && o.x < head.x + head.w + 2 * head.h && o.x + o.w > head.x - 2 * head.h)
    .flatMap((o) => { const v = qtyTest(o.text); return v ? [{ v, o }] : []; });
  if (partNumber) {
    const want = squash(partNumber);
    const rows = bits.filter((b) => squash(b.text).includes(want));
    const same = column.filter(({ o }) => rows.some((r) => Math.abs(r.y + r.h - (o.y + o.h)) < 0.6 * o.h));
    if (same.length === 1) return { value: same[0]!.v };
  }
  return column.length === 1 ? { value: column[0]!.v } : { several: column.length > 1 };
}

export function readFields(pages: TextPage[], kind: DocKind, opt: ReadOptions = {}): ReadResult {
  const joined = pages.map((p) => ({ ...p, bits: joinBits(p.bits) }));
  const all = joined.flatMap((p) => p.bits);
  const letters = all.reduce((n, b) => n + squash(b.text).length, 0);
  if (letters < 20) return { hasText: false, fields: {}, notes: [] };

  const fields: FoundFields = {};
  const notes: string[] = [];
  const set = (k: FieldKey, v: string | undefined) => { if (v) fields[k] = v; };
  const every = (label: RegExp, test: Test, ways?: Hit["how"][]) => joined.flatMap((p) => hits(p.bits, label, test, ways));

  if (kind === "drawing") {
    const p = joined[0]!;
    const pick = (label: RegExp, test: Test, ways?: Hit["how"][]) => nearestTitleBlock(p, hits(p.bits, label, test, ways));
    set("part_number", pick(LABEL.part_number, idTest(2)) ?? pick(LABEL.drawing_number, idTest(2)));
    set("revision", pick(LABEL.revision, revTest));
    // "DESCRIPTION" also heads revision tables and parts lists, so skip it when other headings share its row.
    const soloDescription = p.bits.filter((b) => {
      if (!LABEL.description.test(b.text)) return true;
      return !p.bits.some((o) => o !== b && Math.abs(o.y - b.y) < b.h && /^(?:REV|DATE|QTY|QUANTITY|ITEM|ZONE|BY|ECO|ECN)\b/i.test(o.text));
    });
    set("name", pick(LABEL.title, words(120)) ?? nearestTitleBlock(p, hits(soloDescription, LABEL.description, words(120))));
    set("material", pick(LABEL.material, materialTest));
    set("material_size", pick(LABEL.material_size, materialTest));
    set("number", pick(LABEL.number, idTest(2)));
    set("po_number", pick(LABEL.po_number, idTest(2)));
    // A quantity in a column is a parts list (pieces per assembly), not the order.
    set("quantity", agreed(hits(p.bits, LABEL.quantity, qtyTest, ["after", "right"])));
  } else {
    const po = every(LABEL.po_number, idTest(2)).sort((a, b) => HOW_RANK[a.how] - HOW_RANK[b.how]);
    set("po_number", po[0]?.value);
    const q = poQuantity(all, opt.partNumber);
    set("quantity", q.value);
    if (q.several) notes.push("The PO has more than one quantity, so quantity was left blank.");
    const dates = every(LABEL.due_date, (s) => (parseDate(s) ? s : null)).map((h) => ({ raw: h.value, iso: parseDate(h.value) }));
    const isos = new Set(dates.map((d) => d.iso));
    if (isos.has("ambiguous")) notes.push(`The due date on the PO (${dates.find((d) => d.iso === "ambiguous")!.raw.slice(0, 12).trim()}) can be read two ways, so it was left blank.`);
    else if (isos.size === 1) set("due_date", dates[0]!.iso ?? undefined);
    else if (isos.size > 1) notes.push("The PO has more than one due date, so it was left blank.");
    if (opt.partNumber) {
      if (!squash(all.map((b) => b.text).join(" ")).includes(squash(opt.partNumber))) notes.push(`Part number ${opt.partNumber} isn't on this PO. Make sure the two belong together.`);
    } else set("part_number", agreed(every(LABEL.part_number, idTest(2))));
  }
  set("customer", findCustomer(all, opt));
  return { hasText: true, fields, notes };
}

/** Next number in the shop's own sequence: WO-1539 → WO-1540. */
export function nextWorkOrderNumber(existing: string[]): string {
  let best = 0, width = 0;
  for (const n of existing) {
    const m = /^WO-(\d{1,8})$/i.exec(n.trim());
    if (m && Number(m[1]) > best) { best = Number(m[1]); width = m[1]!.length; }
  }
  return best ? `WO-${String(best + 1).padStart(width, "0")}` : "";
}
