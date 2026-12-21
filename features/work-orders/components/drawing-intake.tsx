"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FileUp, FileCheck2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { FormAlert } from "@/components/ui/form-alert";
import { Input, NumberInput } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { inspectPdf, pdfProblem, uploadSheet, type Margin } from "@/features/traveler/pdf-browser";
import { savePart, saveWorkOrder } from "../actions";
import { FIELD_LABEL, type DocKind, type FieldKey, type ReadResult } from "../drawing-text";

type Doc = { file: File; opened: boolean; margin: Margin; read: ReadResult };
type Values = Record<FieldKey, string>;
type Source = "drawing" | "po" | "next" | "typed";

const KEYS = Object.keys(FIELD_LABEL) as FieldKey[];
const EMPTY = Object.fromEntries(KEYS.map((k) => [k, ""])) as Values;
const SOURCE_TEXT: Record<Exclude<Source, "typed">, string> = { drawing: "Read from the drawing", po: "Read from the PO", next: "Next number. Change it if yours is different." };
/** The order's own details come from the PO first; the part's from the drawing first. */
const PO_FIRST: FieldKey[] = ["customer", "po_number", "quantity", "due_date"];

export function DrawingIntake({ orgId, orgName, travelerOn, suggestedNumber, customers }: { orgId: string; orgName: string; travelerOn: boolean; suggestedNumber: string; customers: string[] }) {
  const router = useRouter();
  const [docs, setDocs] = React.useState<{ drawing?: Doc; po?: Doc }>({});
  const [reading, setReading] = React.useState<DocKind | null>(null);
  const [v, setV] = React.useState<Values>({ ...EMPTY, number: suggestedNumber });
  const [source, setSource] = React.useState<Partial<Record<FieldKey, Source>>>(suggestedNumber ? { number: "next" } : {});
  const [operations, setOperations] = React.useState("OP1, OP2");
  const [precut, setPrecut] = React.useState(false);
  const [milling, setMilling] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [saving, setSaving] = React.useState(false);
  // Kept so that trying again after a dropped connection carries on instead of making a second work order.
  const saved = React.useRef<{ wo?: string; part?: string }>({});

  async function onPick(kind: DocKind, file: File | undefined) {
    if (!file) return;
    setError(null);
    const problem = pdfProblem(file);
    if (problem) return setError(problem);
    setReading(kind);
    const opt = { ownName: orgName, knownCustomers: customers };
    const drawing = kind === "drawing" ? { file, ...(await inspectPdf(file, "drawing", opt)) } : docs.drawing;
    // The PO is read again when the drawing changes: the part number picks its line.
    const poFile = kind === "po" ? file : docs.po?.file;
    const po = poFile ? { file: poFile, ...(await inspectPdf(poFile, "po", { ...opt, partNumber: drawing?.read.fields.part_number })) } : undefined;
    setDocs({ drawing, po });

    const next = { ...v };
    const from = { ...source };
    for (const k of KEYS) {
      if (from[k] === "typed") continue; // never overwrite what someone typed
      const order: DocKind[] = PO_FIRST.includes(k) ? ["po", "drawing"] : ["drawing", "po"];
      const hit = order.find((d) => (d === "po" ? po : drawing)?.read.fields[k]);
      if (hit) {
        next[k] = (hit === "po" ? po : drawing)!.read.fields[k]!;
        from[k] = hit;
      } else {
        next[k] = k === "number" ? suggestedNumber : "";
        from[k] = k === "number" && suggestedNumber ? "next" : undefined;
      }
    }
    setV(next);
    setSource(from);
    setReading(null);
  }

  const type = (k: FieldKey, value: string) => {
    setV((o) => ({ ...o, [k]: value }));
    setSource((o) => ({ ...o, [k]: "typed" }));
  };
  const hint = (k: FieldKey) => {
    const s = source[k];
    return s && s !== "typed" ? SOURCE_TEXT[s] : undefined;
  };
  const text = (k: FieldKey, extra?: { required?: boolean; placeholder?: string; type?: string }) => (
    <Field label={FIELD_LABEL[k]} htmlFor={`d-${k}`} hint={hint(k)} error={errors[k]} required={extra?.required}>
      <Input id={`d-${k}`} type={extra?.type} value={v[k]} placeholder={extra?.placeholder} onChange={(e) => type(k, e.target.value)} />
    </Field>
  );

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const drawing = docs.drawing;
    if (!drawing) return setError("Choose the drawing first.");
    // Checked up front so a missing part number doesn't leave a half-made work order.
    const missing: Record<string, string> = {};
    if (!v.number.trim()) missing.number = "Enter the work order number.";
    if (!v.quantity) missing.quantity = "Enter the quantity.";
    if (!v.part_number.trim()) missing.part_number = "Enter the part number.";
    if (!v.name.trim()) missing.name = "Enter the part name.";
    setErrors(missing);
    if (Object.keys(missing).length > 0) return setError("Fill in the highlighted fields. They weren’t found in the PDF.");
    setError(null);
    setSaving(true);
    const stop = (message: string, fields?: Record<string, string>) => {
      setErrors({ ...fields, ...(fields?.quantity_ordered ? { quantity: fields.quantity_ordered } : {}) });
      setError(saved.current.wo ? `${message} The work order itself is saved; press Create again to finish.` : message);
      setSaving(false);
    };
    try {
      const wo = await saveWorkOrder({
        id: saved.current.wo, number: v.number, customer: v.customer, po_number: v.po_number, due_date: v.due_date, status: "open",
        quantity_ordered: v.quantity, notes: "", requires_saw: !precut, requires_milling: milling,
      });
      if (!wo.ok) return stop(wo.error, wo.fieldErrors);
      saved.current.wo = wo.data.id;
      const part = await savePart({
        id: saved.current.part, work_order_id: wo.data.id, name: v.name, part_number: v.part_number, revision: v.revision,
        material: v.material, material_size: v.material_size, quantity: "", operations,
      });
      if (!part.ok) return stop(part.error, part.fieldErrors);
      saved.current.part = part.data.id;
      const sheet = await uploadSheet({ orgId, workOrderId: wo.data.id, file: drawing.file, headerMode: drawing.margin === "busy" ? "strip" : "margin" });
      if (!sheet.ok) return stop(sheet.error);
      toast.success(`${v.number.trim()} created from the drawing.`);
      router.push(`/orders/${wo.data.id}`);
      router.refresh();
    } catch {
      stop("The connection dropped.");
    }
  }

  const picker = (kind: DocKind, label: string, help: string) => {
    const doc = docs[kind];
    return (
      <div className="rounded-[10px] border border-border p-4">
        <input
          id={`pick-${kind}`} type="file" accept="application/pdf,.pdf" className="peer sr-only" disabled={reading !== null || saving}
          onChange={(e) => { void onPick(kind, e.target.files?.[0]); e.target.value = ""; }}
        />
        <Button asChild variant={doc || kind === "po" ? "secondary" : "primary"} className="w-full peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent" aria-busy={reading === kind}>
          <label htmlFor={`pick-${kind}`} className="cursor-pointer">{doc ? <FileCheck2 /> : <FileUp />} {reading === kind ? "Reading…" : doc ? `Change ${label}` : `Choose ${label}`}</label>
        </Button>
        <p className="mt-2 break-words text-sm text-muted">{doc ? doc.file.name : help}</p>
      </div>
    );
  };

  const chosen = [docs.drawing, docs.po].filter((d): d is Doc => !!d);
  const readKeys = KEYS.filter((k) => source[k] === "drawing" || source[k] === "po");
  const pictures = chosen.filter((d) => d.opened && !d.read.hasText);
  const broken = chosen.filter((d) => !d.opened);

  return (
    <form className="space-y-6" noValidate onSubmit={submit}>
      <div className="grid gap-3 sm:grid-cols-2">
        {picker("drawing", "drawing (PDF)", "The drawing the customer emailed.")}
        {picker("po", "customer PO (PDF)", "Optional. The PO #, quantity and due date are usually here, not on the drawing. It’s only read, not saved.")}
      </div>

      <div className="space-y-3" aria-live="polite">
        {broken.map((d) => <FormAlert key={d.file.name} tone="warning">{d.file.name} couldn&rsquo;t be opened. It may be damaged or password-protected.</FormAlert>)}
        {pictures.map((d) => (
          <FormAlert key={d.file.name} tone="warning">{d.file.name} is a picture (a scan) with no text inside, so nothing could be read from it. Type the details in below, or ask the customer for the original PDF.</FormAlert>
        ))}
        {chosen.length > 0 && reading === null && readKeys.length > 0 ? (
          <FormAlert tone="info">Filled in {readKeys.length} {readKeys.length === 1 ? "field" : "fields"}. Check each one against the PDF before you create the work order.</FormAlert>
        ) : null}
        {chosen.some((d) => d.read.hasText) && reading === null && readKeys.length === 0 ? <FormAlert tone="warning">The PDF has text, but none of the details could be picked out. Type them in below.</FormAlert> : null}
        {chosen.flatMap((d) => d.read.notes).map((n) => <FormAlert key={n} tone="warning">{n}</FormAlert>)}
      </div>

      {docs.drawing ? (
        <>
          <section className="space-y-4">
            <h2 className="text-lg font-semibold">Work order</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {text("number", { required: true, placeholder: "WO-1540" })}
              {text("customer")}
              {text("po_number")}
              <Field label={FIELD_LABEL.quantity} htmlFor="d-quantity" hint={hint("quantity")} error={errors.quantity} required>
                <NumberInput id="d-quantity" integer value={v.quantity} onChange={(e) => type("quantity", e.target.value.replace(/\D/g, ""))} />
              </Field>
              {text("due_date", { type: "date" })}
            </div>
          </section>
          <section className="space-y-4">
            <h2 className="text-lg font-semibold">Part</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {text("part_number", { required: true })}
              {text("revision")}
              {text("name", { required: true })}
              {text("material")}
              {text("material_size")}
              <Field label="Operations" htmlFor="d-ops" hint="In order, separated by commas." error={errors.operations}>
                <Input id="d-ops" value={operations} onChange={(e) => setOperations(e.target.value)} />
              </Field>
            </div>
            <div className="divide-y divide-border rounded-md border border-border px-3">
              <div className="flex min-h-12 items-center justify-between gap-3 py-2">
                <label htmlFor="d-precut" className="text-sm"><span className="font-medium">Pre-cut material</span><span className="block text-muted">Arrives already cut, so the traveler skips the saw.</span></label>
                <Switch id="d-precut" checked={precut} onCheckedChange={setPrecut} />
              </div>
              <div className="flex min-h-12 items-center justify-between gap-3 py-2">
                <label htmlFor="d-mill" className="text-sm"><span className="font-medium">Goes to milling</span><span className="block text-muted">Adds “Received at milling” to the traveler.</span></label>
                <Switch id="d-mill" checked={milling} onCheckedChange={setMilling} />
              </div>
            </div>
          </section>
          {error ? <FormAlert>{error}</FormAlert> : null}
          <Button type="submit" size="lg" className="w-full" loading={saving} disabled={reading !== null}>Create work order</Button>
          <p className="text-sm text-muted">
            {travelerOn
              ? "The drawing is saved with the work order. Open it and tap Print with QR to print it with the header filled in."
              : "The drawing is saved with the work order. Printing it with the header and QR needs the traveler turned on (Admin → Settings → Traveler)."}
          </p>
        </>
      ) : error ? <FormAlert>{error}</FormAlert> : null}
    </form>
  );
}
