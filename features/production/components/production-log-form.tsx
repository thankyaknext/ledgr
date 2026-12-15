"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, Minus, Plus, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StickyActionBar } from "@/components/workspace/section";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, NumberInput, Textarea } from "@/components/ui/input";
import { FormAlert } from "@/components/ui/form-alert";
import { ProgressBar } from "@/components/ui/progress";
import { cn, newIdempotencyKey } from "@/lib/utils";
import { MACHINE_STATUS_LABEL, type MachineStatus } from "@/lib/machines";
import { SHAPE_FIELDS, SHAPE_LABEL, SHAPES, productionLogSchema, type Shape } from "../schema";
import { createProductionLog } from "../actions";
import { jobProgress } from "../job-actions";
import type { JobOption } from "../queries";
import { JobPicker } from "./job-picker";

export interface CutValues {
  shape: Shape;
  diameter: string;
  across_flats: string;
  thickness: string;
  width: string;
  outer_diameter: string;
  wall: string;
  length: string;
  material_grade: string;
  heat_lot: string;
}

export interface LastEntry {
  job: JobOption;
  machineId: string | null;
  setupId: string | null;
  operation: string | null;
  pieces: number;
  cut: CutValues | null;
}

const EMPTY_CUT: CutValues = {
  shape: "round",
  diameter: "",
  across_flats: "",
  thickness: "",
  width: "",
  outer_diameter: "",
  wall: "",
  length: "",
  material_grade: "",
  heat_lot: "",
};

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  name,
}: {
  label: string;
  options: { value: T; label: string }[];
  value: T | "";
  onChange: (v: T) => void;
  name: string;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-1.5" role="radiogroup">
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              "flex h-11 cursor-pointer items-center rounded-md border px-3 text-sm transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus",
              value === o.value ? "border-chip-teal-dot bg-chip-teal-bg font-medium text-chip-teal-fg" : "border-border-strong hover:bg-hover",
            )}
          >
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="sr-only" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function ProductionLogForm({
  department,
  machines,
  recent,
  last,
  withCut = false,
  withSetup = false,
  unitLabel = "in",
  initialJob,
  checkedMachineIds,
  blockedMachineIds,
}: {
  department: string;
  machines: { id: string; name: string; status: MachineStatus }[];
  recent: JobOption[];
  last: LastEntry | null;
  withCut?: boolean;
  withSetup?: boolean;
  unitLabel?: string;
  initialJob?: JobOption | null;
  /** When set (turning), machines must have today's signed checklist before pieces can be logged. */
  checkedMachineIds?: string[];
  /** Machines with a problem on today's checklist that a supervisor hasn't cleared. */
  blockedMachineIds?: string[];
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [job, setJob] = React.useState<JobOption | null>(initialJob ?? last?.job ?? null);
  const [machineId, setMachineId] = React.useState<string>(last?.machineId ?? (machines.length === 1 ? machines[0]!.id : ""));
  const [setupId, setSetupId] = React.useState<string>(last?.setupId ?? "");
  const [operation, setOperation] = React.useState<string>(last?.operation ?? "");
  const [pieces, setPieces] = React.useState<string>("");
  const [notes, setNotes] = React.useState("");
  const [showNotes, setShowNotes] = React.useState(false);
  const [cut, setCut] = React.useState<CutValues>(last?.cut ?? EMPTY_CUT);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const idemKey = React.useRef(newIdempotencyKey());
  const piecesRef = React.useRef<HTMLInputElement>(null);

  const { data: progress } = useQuery({
    queryKey: ["job-progress", job?.partId, department],
    queryFn: () => (job ? jobProgress(job.partId, department) : Promise.resolve(null)),
    enabled: Boolean(job),
  });

  // Default to the newest setup for the part when the current choice is not valid.
  React.useEffect(() => {
    if (!withSetup || !progress) return;
    if (!progress.setups.some((s) => s.id === setupId)) setSetupId(progress.setups[0]?.id ?? "");
  }, [withSetup, progress, setupId]);

  // Operations (OP1, OP2…) apply to machining departments, not the saw.
  const operations = React.useMemo(() => (department === "saw" ? [] : (progress?.operations ?? [])), [department, progress?.operations]);
  React.useEffect(() => {
    if (operations.length === 0) return;
    if (!operations.some((o) => o.operation === operation)) {
      const req = progress?.required ?? 0;
      setOperation((operations.find((o) => o.pieces < req) ?? operations[0]!).operation);
    }
  }, [operations, operation, progress?.required]);

  const selectedSetup = progress?.setups.find((s) => s.id === setupId);

  function duplicateLast() {
    if (!last) return;
    setJob(last.job);
    setMachineId(last.machineId ?? "");
    setSetupId(last.setupId ?? "");
    setOperation(last.operation ?? "");
    setPieces(String(last.pieces));
    if (last.cut) setCut(last.cut);
    toast.message("Filled from your last entry. Check and save.");
    requestAnimationFrame(() => piecesRef.current?.focus());
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const input = {
      department,
      workOrderId: job?.workOrderId ?? "",
      partId: job?.partId ?? "",
      machineId: machineId || undefined,
      setupId: withSetup ? setupId || undefined : undefined,
      operation: operations.length ? operation || undefined : undefined,
      pieces,
      notes: notes || undefined,
      idempotencyKey: idemKey.current,
      cut: withCut ? { ...cut, unit: "in" as const } : undefined,
    };
    const check = productionLogSchema.safeParse(input);
    if (!check.success) {
      const errs: Record<string, string> = {};
      for (const i of check.error.issues) {
        const k = i.path.map(String).join(".");
        if (!(k in errs)) errs[k] = i.message;
      }
      setErrors(errs);
      setFormError(check.error.issues[0]?.message ?? "Check the highlighted fields.");
      return;
    }
    setErrors({});
    start(async () => {
      const res = await createProductionLog(input);
      if (!res.ok) {
        setFormError(res.error);
        setErrors(res.fieldErrors ?? {});
        return;
      }
      toast.success(res.message ?? "Logged");
      idemKey.current = newIdempotencyKey();
      setPieces("");
      setNotes("");
      setShowNotes(false);
      void queryClient.invalidateQueries({ queryKey: ["job-progress", job?.partId] });
      router.refresh();
    });
  }

  const selectedMachine = machines.find((m) => m.id === machineId);
  const outOfService = Boolean(selectedMachine && selectedMachine.status !== "active");
  const isBlocked = !outOfService && Boolean(blockedMachineIds && machineId && blockedMachineIds.includes(machineId));
  const needsCheck = !outOfService && Boolean(checkedMachineIds && machineId && !isBlocked && !checkedMachineIds.includes(machineId));
  const stepPieces = (d: number) => setPieces((p) => String(Math.max(1, (Number(p) || 0) + d)));
  const required = progress?.required ?? job?.quantity ?? 0;
  const selectedOp = operations.find((o) => o.operation === operation);
  const done = selectedOp ? selectedOp.pieces : (progress?.departmentTotal ?? 0);
  const machineOptions = machines.filter((m) => m.status !== "retired");

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {formError ? <FormAlert>{formError}</FormAlert> : null}

      <Field label="Work order & part" htmlFor={`${department}-job`} error={errors.partId || errors.workOrderId} required>
        <JobPicker id={`${department}-job`} value={job} onChange={setJob} recent={recent} />
      </Field>

      {operations.length > 0 ? (
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Operation</legend>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3" role="radiogroup">
            {operations.map((o) => (
              <label
                key={o.operation}
                className={cn(
                  "flex min-h-12 cursor-pointer flex-col justify-center rounded-md border px-3 py-1.5 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus",
                  operation === o.operation ? "border-chip-teal-dot bg-chip-teal-bg text-chip-teal-fg" : "border-border-strong hover:bg-hover",
                )}
              >
                <input type="radio" name={`${department}-operation`} value={o.operation} checked={operation === o.operation} onChange={() => setOperation(o.operation)} className="sr-only" />
                <span className="text-sm font-semibold">{o.operation}</span>
                <span className="text-xs tabular">{o.pieces} / {required} done</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}

      {job ? (
        <div className="rounded-lg border border-border bg-band px-3 py-2.5">
          <div className="mb-1.5 flex items-baseline justify-between text-sm">
            <span className="text-muted">{department === "saw" ? "Cut so far" : selectedOp ? `${selectedOp.operation} so far` : "Logged so far"}</span>
            <span className="font-semibold tabular">
              {done} / {required}
              {done > required ? <span className="ml-1 text-warning">(+{done - required})</span> : null}
            </span>
          </div>
          <ProgressBar value={done} max={required} label={`${done} of ${required} pieces`} />
        </div>
      ) : null}

      {progress?.checkDue && progress.checkDue.since >= progress.checkDue.everyN ? (
        <div className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning-soft px-3 py-2.5 text-sm text-warning" role="status">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div>
            Tight-tolerance check due: {progress.checkDue.since} pieces since the last check (every {progress.checkDue.everyN}).{" "}
            <Link className="font-medium underline" href={`/turning/inspection/new?type=tight_tolerance${setupId ? `&setup=${setupId}` : ""}`}>Measure now</Link>
          </div>
        </div>
      ) : null}

      {machineOptions.length > 0 ? (
        machineOptions.length <= 4 ? (
          <Segmented
            label="Machine"
            name={`${department}-machine`}
            value={machineId}
            onChange={setMachineId}
            options={machineOptions.map((m) => ({ value: m.id, label: m.status === "active" ? m.name : `${m.name} (${MACHINE_STATUS_LABEL[m.status].toLowerCase()})` }))}
          />
        ) : (
          <Field label="Machine" htmlFor={`${department}-machine`}>
            <NativeSelect id={`${department}-machine`} value={machineId} onChange={(e) => setMachineId(e.target.value)}>
              <option value="">Choose a machine</option>
              {machineOptions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}{m.status === "active" ? "" : ` (${MACHINE_STATUS_LABEL[m.status].toLowerCase()})`}
                  {checkedMachineIds && m.status === "active" ? (checkedMachineIds.includes(m.id) ? " ✓ checked" : blockedMachineIds?.includes(m.id) ? " (checklist problem)" : " (checklist not done)") : ""}
                </option>
              ))}
            </NativeSelect>
          </Field>
        )
      ) : null}

      {checkedMachineIds && !machineId ? (
        <p className="text-sm text-muted">Choose the lathe you are running.</p>
      ) : null}
      {outOfService && selectedMachine ? (
        <div className="flex items-start gap-2 rounded-md border border-danger/40 bg-danger-soft px-3 py-3 text-sm text-danger" role="alert">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            {selectedMachine.name} is marked <strong>{MACHINE_STATUS_LABEL[selectedMachine.status].toLowerCase()}</strong>. A supervisor must set it back to
            Available before it runs.
          </span>
        </div>
      ) : null}
      {isBlocked ? (
        <div className="flex flex-col gap-3 rounded-md border border-danger/40 bg-danger-soft px-3 py-3 text-sm text-danger sm:flex-row sm:items-center sm:justify-between" role="alert">
          <div className="flex items-start gap-2">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{selectedMachine?.name ?? "This machine"} has a problem reported on today&apos;s checklist. It can&apos;t run until a supervisor clears it.</span>
          </div>
          <Button asChild size="sm" variant="secondary" className="shrink-0">
            <Link href={`/turning/checklist/${machineId}`}>View problem</Link>
          </Button>
        </div>
      ) : null}
      {needsCheck ? (
        <div className="flex flex-col gap-3 rounded-md border border-warning/40 bg-warning-soft px-3 py-3 text-sm text-warning sm:flex-row sm:items-center sm:justify-between" role="alert">
          <div className="flex items-start gap-2">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>{selectedMachine?.name ?? "This machine"} hasn&apos;t had today&apos;s daily checklist. Check it before running it.</span>
          </div>
          <Button asChild size="sm" className="shrink-0">
            <Link href={`/turning/checklist/${machineId}`}>Do the checklist</Link>
          </Button>
        </div>
      ) : null}

      {withSetup && job ? (
        <div className="space-y-2">
          <Field label="Setup" htmlFor={`${department}-setup`} hint={progress && progress.setups.length === 0 ? "No setup recorded for this part yet." : undefined}>
            <NativeSelect id={`${department}-setup`} value={setupId} onChange={(e) => setSetupId(e.target.value)}>
              <option value="">No setup</option>
              {progress?.setups.map((s) => (
                <option key={s.id} value={s.id}>{s.label}{s.status === "draft" ? " (draft)" : ""}</option>
              ))}
            </NativeSelect>
          </Field>
          {selectedSetup && !selectedSetup.firstRunApproved ? (
            <div className="flex items-start gap-2 rounded-md border border-warning/30 bg-warning-soft px-3 py-2.5 text-sm text-warning" role="status">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              <div>
                No approved first-run inspection for this setup yet.{" "}
                <Link className="font-medium underline" href={`/turning/inspection/new?type=first_run&setup=${selectedSetup.id}`}>Record the first piece</Link>{" "}
                and ask your supervisor to approve it.
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {withCut ? (
        <div className="space-y-4 rounded-md border border-border p-3 sm:p-4">
          <Segmented
            label="Stock shape"
            name={`${department}-shape`}
            value={cut.shape}
            onChange={(shape) => setCut({ ...cut, shape })}
            options={SHAPES.map((s) => ({ value: s, label: SHAPE_LABEL[s] }))}
          />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {SHAPE_FIELDS[cut.shape].map((f) => (
              <Field key={f.key} label={f.label} htmlFor={`cut-${f.key}`} error={errors[`cut.${f.key}`]} required>
                <NumberInput
                  id={`cut-${f.key}`}
                  unit={unitLabel}
                  value={cut[f.key]}
                  onChange={(e) => setCut({ ...cut, [f.key]: e.target.value })}
                  placeholder="0.000"
                />
              </Field>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Material grade" htmlFor="cut-grade">
              <Input id="cut-grade" value={cut.material_grade} onChange={(e) => setCut({ ...cut, material_grade: e.target.value })} placeholder="4140 HT" />
            </Field>
            <Field label="Heat / lot no." htmlFor="cut-heat">
              <Input id="cut-heat" value={cut.heat_lot} onChange={(e) => setCut({ ...cut, heat_lot: e.target.value })} placeholder="Optional" />
            </Field>
          </div>
        </div>
      ) : null}

      <Field label={department === "saw" ? "Pieces cut" : "Pieces"} htmlFor={`${department}-pieces`} error={errors.pieces} required>
        <div className="flex items-stretch gap-2">
          <button type="button" onClick={() => stepPieces(-1)} className="flex size-12 shrink-0 items-center justify-center rounded-md border border-border-strong hover:bg-hover" aria-label="One fewer piece">
            <Minus className="size-5" />
          </button>
          <NumberInput
            ref={piecesRef}
            id={`${department}-pieces`}
            integer
            value={pieces}
            onChange={(e) => setPieces(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className="h-12 text-center text-xl font-semibold"
            placeholder="0"
          />
          <button type="button" onClick={() => stepPieces(1)} className="flex size-12 shrink-0 items-center justify-center rounded-md border border-border-strong hover:bg-hover" aria-label="One more piece">
            <Plus className="size-5" />
          </button>
        </div>
      </Field>

      {showNotes ? (
        <Field label="Note" htmlFor={`${department}-notes`}>
          <Textarea id={`${department}-notes`} value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
        </Field>
      ) : (
        <button type="button" className="text-sm font-medium text-accent hover:underline" onClick={() => setShowNotes(true)}>
          + Add a note
        </button>
      )}

      <StickyActionBar className="flex flex-row-reverse gap-2">
        <Button type="submit" size="xl" className="min-w-0 flex-1" loading={pending} disabled={needsCheck || isBlocked || outOfService || Boolean(checkedMachineIds && !machineId)}>
          {pieces ? `Log ${pieces} ${pieces === "1" ? "piece" : "pieces"}` : "Log pieces"}
        </Button>
        {last ? (
          <Button type="button" variant="subtle" size="xl" className="shrink-0 border border-dashed border-border-strong px-4" onClick={duplicateLast}>
            <Copy aria-hidden /> <span className="max-[359px]:sr-only">Duplicate last</span>
          </Button>
        ) : null}
      </StickyActionBar>
    </form>
  );
}
