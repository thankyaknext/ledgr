"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCheck, Plus, Save, Timer, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, NumberInput, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { FormAlert } from "@/components/ui/form-alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { finalizeSetup, markSetupEnded, saveSetupDraft } from "../setup-actions";

export interface SetupDraft {
  machine_id: string;
  operation: string;
  chuck: string;
  jaw_type: string;
  jaw_bore_size: string;
  collet: string;
  tailstock: boolean;
  steady_rest: boolean;
  workholding_notes: string;
  stick_out: string;
  stop_position: string;
  program_name: string;
  program_revision: string;
  tool_layout: { station: string; tool: string; offset: string }[];
  notes: string;
}

function toPayload(v: SetupDraft) {
  const n = (s: string) => (s.trim() === "" ? null : s.trim());
  return {
    ...v,
    machine_id: v.machine_id || null,
    chuck: n(v.chuck),
    jaw_type: n(v.jaw_type),
    jaw_bore_size: v.jaw_bore_size,
    collet: n(v.collet),
    workholding_notes: n(v.workholding_notes),
    stick_out: v.stick_out,
    stop_position: n(v.stop_position),
    program_name: n(v.program_name),
    program_revision: n(v.program_revision),
    notes: n(v.notes),
  };
}

export function SetupEditor({ id, initial, machines, startedAt, endedAt }: { id: string; initial: SetupDraft; machines: { id: string; name: string }[]; startedAt: string | null; endedAt: string | null }) {
  const router = useRouter();
  const [v, setV] = React.useState(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [confirm, setConfirm] = React.useState(false);
  const [pending, start] = React.useTransition();
  const set = <K extends keyof SetupDraft>(k: K, val: SetupDraft[K]) => setV((s) => ({ ...s, [k]: val }));
  const run = (fn: () => Promise<{ ok: true; message?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> }>, after?: () => void) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) {
        setError(res.error);
        setErrors(res.fieldErrors ?? {});
        return;
      }
      setErrors({});
      toast.success(res.message ?? "Saved");
      after?.();
      router.refresh();
    });
  const elapsed = startedAt ? Math.round(((endedAt ? Date.parse(endedAt) : Date.now()) - Date.parse(startedAt)) / 60000) : null;

  return (
    <form
      className="space-y-6"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        run(() => saveSetupDraft(id, toPayload(v)));
      }}
    >
      {error ? <FormAlert>{error}</FormAlert> : null}
      <div className="flex flex-wrap items-center gap-3 rounded-md bg-surface px-3 py-2.5 text-sm">
        <Timer className="size-4 text-muted" aria-hidden />
        <span>{elapsed !== null ? `Setup time ${elapsed} min${endedAt ? "" : " (running)"}` : "No start time"}</span>
        {!endedAt && startedAt ? (
          <Button type="button" size="sm" variant="secondary" className="ml-auto" onClick={() => run(() => markSetupEnded(id))}>Stop setup timer</Button>
        ) : null}
      </div>

      <Card>
        <CardHeader><CardTitle>Machine & program</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="Machine" htmlFor="s-machine">
            <NativeSelect id="s-machine" value={v.machine_id} onChange={(e) => set("machine_id", e.target.value)}>
              <option value="">—</option>
              {machines.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Operation" htmlFor="s-op" error={errors.operation} required><Input id="s-op" value={v.operation} onChange={(e) => set("operation", e.target.value)} /></Field>
          <Field label="Program" htmlFor="s-prog"><Input id="s-prog" value={v.program_name} onChange={(e) => set("program_name", e.target.value)} placeholder="O1180" /></Field>
          <Field label="Revision" htmlFor="s-rev"><Input id="s-rev" value={v.program_revision} onChange={(e) => set("program_revision", e.target.value)} /></Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Workholding</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Chuck" htmlFor="s-chuck"><Input id="s-chuck" value={v.chuck} onChange={(e) => set("chuck", e.target.value)} placeholder="8 in 3-jaw hydraulic" /></Field>
            <Field label="Jaws" htmlFor="s-jaws"><Input id="s-jaws" value={v.jaw_type} onChange={(e) => set("jaw_type", e.target.value)} placeholder="Soft jaws" /></Field>
            <Field label="Jaw bore size" htmlFor="s-bore" error={errors.jaw_bore_size}><NumberInput id="s-bore" unit="in" value={v.jaw_bore_size} onChange={(e) => set("jaw_bore_size", e.target.value)} /></Field>
            <Field label="Collet" htmlFor="s-collet"><Input id="s-collet" value={v.collet} onChange={(e) => set("collet", e.target.value)} /></Field>
            <Field label="Stick-out" htmlFor="s-stick" error={errors.stick_out}><NumberInput id="s-stick" unit="in" value={v.stick_out} onChange={(e) => set("stick_out", e.target.value)} /></Field>
            <Field label="Stop position" htmlFor="s-stop"><Input id="s-stop" value={v.stop_position} onChange={(e) => set("stop_position", e.target.value)} placeholder="Bar stop at Z-5.100" /></Field>
            <div className="flex min-h-11 items-center justify-between rounded-md border border-border px-3 sm:mt-6">
              <label htmlFor="s-tail" className="text-sm font-medium">Tailstock</label>
              <Switch id="s-tail" checked={v.tailstock} onCheckedChange={(c) => set("tailstock", c)} />
            </div>
            <div className="flex min-h-11 items-center justify-between rounded-md border border-border px-3 sm:mt-6">
              <label htmlFor="s-steady" className="text-sm font-medium">Steady rest</label>
              <Switch id="s-steady" checked={v.steady_rest} onCheckedChange={(c) => set("steady_rest", c)} />
            </div>
          </div>
          <Field label="Workholding notes" htmlFor="s-wn"><Textarea id="s-wn" rows={2} value={v.workholding_notes} onChange={(e) => set("workholding_notes", e.target.value)} /></Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Tool layout & offsets</CardTitle>
          <Button type="button" size="sm" variant="secondary" onClick={() => set("tool_layout", [...v.tool_layout, { station: `T${String(v.tool_layout.length + 1).padStart(2, "0")}`, tool: "", offset: "" }])}>
            <Plus /> Add row
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {v.tool_layout.length === 0 ? <p className="text-sm text-muted">No tools listed yet.</p> : null}
          {v.tool_layout.map((row, i) => (
            <div key={i} className="grid grid-cols-[72px_1fr_44px] gap-2 sm:grid-cols-[80px_1fr_1fr_44px]">
              <Input aria-label={`Station ${i + 1}`} value={row.station} onChange={(e) => set("tool_layout", v.tool_layout.map((r, j) => (j === i ? { ...r, station: e.target.value } : r)))} />
              <Input aria-label={`Tool ${i + 1}`} placeholder="Tool" value={row.tool} onChange={(e) => set("tool_layout", v.tool_layout.map((r, j) => (j === i ? { ...r, tool: e.target.value } : r)))} />
              <Input aria-label={`Offset notes ${i + 1}`} placeholder="Offset notes" className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto" value={row.offset} onChange={(e) => set("tool_layout", v.tool_layout.map((r, j) => (j === i ? { ...r, offset: e.target.value } : r)))} />
              <button type="button" className="flex size-11 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-danger" aria-label={`Remove row ${i + 1}`} onClick={() => set("tool_layout", v.tool_layout.filter((_, j) => j !== i))}>
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </CardContent>
      </Card>

      <Field label="Setup notes" htmlFor="s-notes"><Textarea id="s-notes" rows={4} value={v.notes} onChange={(e) => set("notes", e.target.value)} /></Field>

      <div className="sticky bottom-[calc(var(--sl-tabbar-h)+12px)] flex flex-col gap-2 rounded-lg border border-border bg-canvas/95 p-2 shadow-pop backdrop-blur sm:flex-row sm:justify-end lg:bottom-4">
        <Button type="submit" variant="secondary" size="lg" loading={pending}><Save aria-hidden /> Save draft</Button>
        <Button type="button" size="lg" onClick={() => setConfirm(true)} disabled={pending}><CheckCheck aria-hidden /> Finalize setup</Button>
      </div>

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent title="Finalize this setup?" description="Finalized setups are locked. Later changes are made by reusing it as a new version.">
          <Button size="lg" className="w-full" loading={pending} onClick={() => run(() => finalizeSetup(id, toPayload(v)), () => setConfirm(false))}>Finalize</Button>
        </DialogContent>
      </Dialog>
    </form>
  );
}
