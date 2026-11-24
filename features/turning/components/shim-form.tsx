"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { History, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, NumberInput, Textarea } from "@/components/ui/input";
import { FormAlert } from "@/components/ui/form-alert";
import { newIdempotencyKey } from "@/lib/utils";
import { parseLength } from "@/lib/units";
import { JobPicker } from "@/features/production/components/job-picker";
import type { JobOption } from "@/features/production/queries";
import { jobProgress } from "@/features/production/job-actions";
import { SHIM_LOCATIONS, SHIM_LOCATION_LABEL, stackTotal } from "../schema";
import { lastShimStack, logShims } from "../shim-actions";

type Item = { thickness: string; quantity: string };

export function ShimForm({ machines, tools, recent }: { machines: { id: string; name: string }[]; tools: { id: string; station: string; description: string; machine_id: string | null }[]; recent: JobOption[] }) {
  const router = useRouter();
  const [machineId, setMachineId] = React.useState(machines[0]?.id ?? "");
  const [toolId, setToolId] = React.useState("");
  const [job, setJob] = React.useState<JobOption | null>(recent[0] ?? null);
  const [setupId, setSetupId] = React.useState("");
  const [location, setLocation] = React.useState<(typeof SHIM_LOCATIONS)[number]>("tool_height");
  const [items, setItems] = React.useState<Item[]>([{ thickness: "", quantity: "1" }]);
  const [reason, setReason] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [pending, start] = React.useTransition();
  const key = React.useRef(newIdempotencyKey());

  const machineTools = tools.filter((t) => !t.machine_id || t.machine_id === machineId);
  const { data: last } = useQuery({
    queryKey: ["last-shim", toolId, job?.partNumber],
    queryFn: () => lastShimStack(toolId, job?.partNumber ?? null),
    enabled: Boolean(toolId),
  });
  const { data: progress } = useQuery({
    queryKey: ["job-progress", job?.partId, "turning"],
    queryFn: () => jobProgress(job!.partId, "turning"),
    enabled: Boolean(job),
  });

  const parsedItems = items.map((i) => ({ thickness: parseLength(i.thickness) ?? 0, quantity: Number(i.quantity) || 0 }));
  const total = stackTotal(parsedItems);

  return (
    <form
      className="space-y-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const res = await logShims({ machineId, toolId, setupId, workOrderId: job?.workOrderId, partId: job?.partId, location, items, reason, notes, idempotencyKey: key.current });
          if (!res.ok) {
            setError(res.error);
            setErrors(res.fieldErrors ?? {});
            return;
          }
          toast.success(res.message ?? "Saved");
          key.current = newIdempotencyKey();
          setReason("");
          setNotes("");
          router.refresh();
        });
      }}
    >
      {error ? <FormAlert>{error}</FormAlert> : null}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Machine" htmlFor="sh-machine" error={errors.machineId} required>
          <NativeSelect id="sh-machine" value={machineId} onChange={(e) => { setMachineId(e.target.value); setToolId(""); }}>
            {machines.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Tool" htmlFor="sh-tool">
          <NativeSelect id="sh-tool" value={toolId} onChange={(e) => setToolId(e.target.value)}>
            <option value="">No specific tool</option>
            {machineTools.map((t) => <option key={t.id} value={t.id}>{t.station} · {t.description}</option>)}
          </NativeSelect>
        </Field>
      </div>
      <Field label="Job" htmlFor="sh-job"><JobPicker id="sh-job" value={job} onChange={setJob} recent={recent} /></Field>
      {progress && progress.setups.length ? (
        <Field label="Setup (optional)" htmlFor="sh-setup">
          <NativeSelect id="sh-setup" value={setupId} onChange={(e) => setSetupId(e.target.value)}>
            <option value="">None</option>
            {progress.setups.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </NativeSelect>
        </Field>
      ) : null}

      {last ? (
        <div className="rounded-lg border border-accent/30 bg-accent-soft/50 p-3 text-sm">
          <div className="flex items-center gap-2 font-semibold text-accent"><History className="size-4" aria-hidden /> Last stack for this tool{job ? ` on ${job.partNumber}` : ""}</div>
          <div className="mt-1 tabular">
            {last.items.map((i) => `${i.quantity} × ${i.thickness.toFixed(4)}`).join(" + ")} = <strong>{last.total.toFixed(4)} in</strong>
          </div>
          <div className="text-muted">{SHIM_LOCATION_LABEL[last.location as keyof typeof SHIM_LOCATION_LABEL]} · {last.recordedBy}{last.workOrderNumber ? ` · ${last.workOrderNumber}` : ""}{last.reason ? ` · ${last.reason}` : ""}</div>
          <Button
            type="button"
            size="sm"
            className="mt-2"
            onClick={() => {
              setItems(last.items.map((i) => ({ thickness: String(i.thickness), quantity: String(i.quantity) })));
              setLocation(last.location as (typeof SHIM_LOCATIONS)[number]);
              toast.message("Stack copied. Check and save.");
            }}
          >
            Use this stack
          </Button>
        </div>
      ) : null}

      <Field label="Where" htmlFor="sh-loc">
        <NativeSelect id="sh-loc" value={location} onChange={(e) => setLocation(e.target.value as (typeof SHIM_LOCATIONS)[number])}>
          {SHIM_LOCATIONS.map((l) => <option key={l} value={l}>{SHIM_LOCATION_LABEL[l]}</option>)}
        </NativeSelect>
      </Field>

      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-medium">Shims in the stack</legend>
        {items.map((it, i) => (
          <div key={i} className="grid grid-cols-[1fr_96px_44px] items-start gap-2">
            <NumberInput aria-label={`Shim ${i + 1} thickness`} unit="in" placeholder="0.002" value={it.thickness} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, thickness: e.target.value } : x)))} aria-invalid={errors[`items.${i}.thickness`] ? true : undefined} />
            <NumberInput aria-label={`Shim ${i + 1} quantity`} integer unit="pcs" value={it.quantity} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, quantity: e.target.value.replace(/\D/g, "") } : x)))} />
            <button type="button" disabled={items.length === 1} className="flex size-11 items-center justify-center rounded-md text-muted hover:bg-surface-2 hover:text-danger disabled:opacity-30" aria-label={`Remove shim ${i + 1}`} onClick={() => setItems(items.filter((_, j) => j !== i))}>
              <Trash2 className="size-4" />
            </button>
          </div>
        ))}
        {Object.entries(errors).filter(([k]) => k.startsWith("items")).slice(0, 1).map(([k, m]) => <p key={k} className="text-xs font-medium text-danger" role="alert">{m}</p>)}
        <div className="flex items-center justify-between pt-1">
          <Button type="button" variant="ghost" size="sm" onClick={() => setItems([...items, { thickness: "", quantity: "1" }])}><Plus /> Add shim</Button>
          <div className="text-sm">Total stack <strong className="tabular" aria-live="polite">{total.toFixed(4)} in</strong></div>
        </div>
      </fieldset>

      <Field label="Reason" htmlFor="sh-reason"><Input id="sh-reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Tool below center, leaving a pip" /></Field>
      <Field label="Notes" htmlFor="sh-notes"><Textarea id="sh-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      <Button type="submit" size="xl" className="w-full" loading={pending}>Save shim stack</Button>
    </form>
  );
}
