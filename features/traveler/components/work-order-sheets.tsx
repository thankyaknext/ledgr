"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FileUp, Printer, Download, Trash2, ArrowUpToLine, AlignVerticalJustifyStart } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Chip } from "@/components/workspace/chip";
import { headerZones } from "../sheet-layout";
import { addWorkOrderSheet, removeWorkOrderSheet, setSheetHeaderMode } from "../sheet-actions";

type Mode = "margin" | "strip";
type Sheet = { id: string; file_name: string; size_bytes: number; page_count: number; header_mode: Mode; created_at: string; uploader: string | null };
type Check = { state: "checking" } | { state: "clear" } | { state: "busy" } | { state: "unknown" };

const MAX = 25 * 1024 * 1024;

/**
 * Renders page 1 in the browser and looks for ink where the header and QR go.
 * Returns "unknown" if the PDF can't be rendered here (the supervisor then checks the preview).
 */
async function checkTopMargin(bytes: ArrayBuffer): Promise<"clear" | "busy" | "unknown"> {
  try {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes.slice(0)) }).promise;
    const page = await doc.getPage(1);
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
    void doc.destroy();
    return "clear";
  } catch {
    return "unknown";
  }
}

export function WorkOrderSheets({ orgId, workOrderId, sheets }: { orgId: string; workOrderId: string; sheets: Sheet[] }) {
  const router = useRouter();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [file, setFile] = React.useState<File | null>(null);
  const [check, setCheck] = React.useState<Check>({ state: "checking" });
  const [mode, setMode] = React.useState<Mode>("margin");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [removing, setRemoving] = React.useState<Sheet | null>(null);

  async function onPick(f: File | undefined) {
    setError(null);
    if (!f) return;
    if (f.type && f.type !== "application/pdf" && !/\.pdf$/i.test(f.name)) return setError("Choose a PDF file.");
    if (f.size > MAX) return setError("The PDF is larger than 25 MB.");
    setFile(f);
    setCheck({ state: "checking" });
    const result = await checkTopMargin(await f.arrayBuffer());
    setCheck({ state: result });
    setMode(result === "busy" ? "strip" : "margin");
  }

  function reset() {
    setFile(null);
    setError(null);
    if (inputRef.current) inputRef.current.value = "";
  }

  async function upload() {
    if (!file) return;
    setBusy(true);
    setError(null);
    const path = `${orgId}/work-orders/${workOrderId}/${crypto.randomUUID()}.pdf`;
    const { error: upErr } = await createClient().storage.from("work-order-sheets").upload(path, file, { contentType: "application/pdf", upsert: false });
    if (upErr) {
      setBusy(false);
      return setError("Upload failed. Check your connection and try again.");
    }
    const res = await addWorkOrderSheet({ workOrderId, storagePath: path, fileName: file.name.slice(0, 200), headerMode: mode });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    toast.success(res.message ?? "Uploaded.");
    reset();
    router.refresh();
  }

  async function switchMode(s: Sheet) {
    const res = await setSheetHeaderMode({ workOrderId, sheetId: s.id, headerMode: s.header_mode === "margin" ? "strip" : "margin" });
    if (res.ok) toast.success(res.message ?? "Saved.");
    else toast.error(res.error);
    router.refresh();
  }

  async function remove(s: Sheet) {
    const res = await removeWorkOrderSheet({ workOrderId, sheetId: s.id });
    setRemoving(null);
    if (res.ok) toast.success(res.message ?? "Removed.");
    else toast.error(res.error);
    router.refresh();
  }

  const href = (s: Sheet, download = false) => `/api/work-orders/${workOrderId}/sheets/${s.id}${download ? "?download=1" : ""}`;

  return (
    <div className="space-y-4">
      {sheets.length > 0 ? (
        <ul className="divide-y divide-border border-y border-border">
          {sheets.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1 py-3">
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{s.file_name}</div>
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
                  <span>{s.page_count} {s.page_count === 1 ? "page" : "pages"} · {(s.size_bytes / 1024 / 1024).toFixed(1)} MB{s.uploader ? ` · ${s.uploader}` : ""}</span>
                  <Chip tone={s.header_mode === "margin" ? "teal" : "blue"} size="sm">{s.header_mode === "margin" ? "Header in top margin" : "Header above drawing"}</Chip>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild size="sm"><a href={href(s)} target="_blank" rel="noreferrer"><Printer /> Print with QR</a></Button>
                <Button asChild size="sm" variant="secondary"><a href={href(s, true)}><Download /> PDF</a></Button>
                <Button size="sm" variant="ghost" onClick={() => void switchMode(s)}>
                  {s.header_mode === "margin" ? <><ArrowUpToLine /> Move header above</> : <><AlignVerticalJustifyStart /> Put header in margin</>}
                </Button>
                <Button size="sm" variant="ghost" aria-label={`Remove ${s.file_name}`} onClick={() => setRemoving(s)}><Trash2 /></Button>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      {error ? <FormAlert>{error}</FormAlert> : null}

      {file ? (
        <div className="space-y-3 rounded-[10px] border border-border p-4">
          <div className="font-medium">{file.name}</div>
          {check.state === "checking" ? <p className="text-sm text-muted">Checking the top of the drawing…</p> : null}
          {check.state === "clear" ? <FormAlert tone="success">The top margin is blank. The header and QR go there; the drawing stays full size.</FormAlert> : null}
          {check.state === "busy" ? (
            <FormAlert tone="warning">Something is printed where the header goes. The app will add a band above the drawing instead, so nothing is covered.</FormAlert>
          ) : null}
          {check.state === "unknown" ? <FormAlert tone="info">The app couldn&rsquo;t check this PDF. Open the printout after uploading and make sure nothing is covered.</FormAlert> : null}
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Where the header and QR go</legend>
            {([
              ["margin", "In the top margin", "Drawing stays full size. Only if the top of the page is blank."],
              ["strip", "In a band above the drawing", "Nothing is ever covered. The page gets a little taller."],
            ] as const).map(([value, label, help]) => (
              <label key={value} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md px-1 py-1.5">
                <input type="radio" name="sheet-mode" value={value} checked={mode === value} onChange={() => setMode(value)} className="mt-1 size-4 accent-[var(--color-accent)]" />
                <span className="text-sm"><span className="font-medium">{label}</span><span className="block text-muted">{help}</span></span>
              </label>
            ))}
          </fieldset>
          <div className="flex gap-2">
            <Button onClick={() => void upload()} disabled={busy || check.state === "checking"} aria-busy={busy}><FileUp /> {busy ? "Uploading…" : "Upload"}</Button>
            <Button variant="ghost" onClick={reset} disabled={busy}>Cancel</Button>
          </div>
        </div>
      ) : (
        <div>
          <input ref={inputRef} id={`sheet-${workOrderId}`} type="file" accept="application/pdf,.pdf" className="sr-only" onChange={(e) => void onPick(e.target.files?.[0])} />
          <Button asChild variant="secondary">
            <label htmlFor={`sheet-${workOrderId}`} className="cursor-pointer"><FileUp /> Upload customer drawing (PDF)</label>
          </Button>
          <p className="mt-2 text-sm text-muted">Use the PDF the customer emailed. The app adds QTY, WO#, PO#, material and heat # and the traveler QR when you print. The uploaded file is never changed.</p>
        </div>
      )}

      <Dialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        <DialogContent title="Remove this sheet?" description="It won’t show on the work order any more. The file is kept for the record.">
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setRemoving(null)}>Keep it</Button>
            <Button variant="danger" onClick={() => removing && void remove(removing)}>Remove</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
