"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { CheckCircle2, CircleAlert, CircleDot } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, NumberInput, Textarea } from "@/components/ui/input";
import { FormAlert } from "@/components/ui/form-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { cn, newIdempotencyKey } from "@/lib/utils";
import { deviation, evaluate, formatTol, limits, type ToleranceResult } from "@/lib/tolerance";
import { JobPicker } from "@/features/production/components/job-picker";
import type { JobOption } from "@/features/production/queries";
import { jobProgress } from "@/features/production/job-actions";
import { getPlan, recordInspection } from "../inspection-actions";

const RESULT_STYLE: Record<ToleranceResult, { cls: string; label: string; Icon: typeof CheckCircle2 }> = {
  pass: { cls: "border-chip-green-bd bg-chip-green-bg text-chip-green-fg", label: "In tolerance", Icon: CheckCircle2 },
  warn: { cls: "border-chip-yellow-bd bg-chip-yellow-bg text-chip-yellow-fg", label: "Near limit", Icon: CircleDot },
  fail: { cls: "border-chip-red-bd bg-chip-red-bg text-chip-red-fg", label: "Out of tolerance", Icon: CircleAlert },
};

export function ResultPill({ result }: { result: ToleranceResult }) {
  const s = RESULT_STYLE[result];
  return (
    <span className={cn("inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-xs font-medium", s.cls)}>
      <s.Icon className="size-3" aria-hidden /> {s.label}
    </span>
  );
}

export function InspectionForm({
  recent,
  machines,
  tools,
  initialJob,
  initialType,
  initialSetupId,
  initialMachineId,
  warnFraction,
}: {
  recent: JobOption[];
  machines: { id: string; name: string }[];
  tools: { id: string; station: string; description: string; machine_id: string | null }[];
  initialJob: JobOption | null;
  initialType: "first_run" | "tight_tolerance";
  initialSetupId: string | null;
  initialMachineId: string | null;
  warnFraction: number;
}) {
  const router = useRouter();
  const [type, setType] = React.useState(initialType);
  const [job, setJob] = React.useState<JobOption | null>(initialJob);
  const [setupId, setSetupId] = React.useState(initialSetupId ?? "");
  const [machineId, setMachineId] = React.useState(initialMachineId ?? machines[0]?.id ?? "");
  const [toolId, setToolId] = React.useState("");
  const [piece, setPiece] = React.useState(initialType === "first_run" ? "1" : "");
  const [values, setValues] = React.useState<Record<string, { measured: string; note: string; instrument: string }>>({});
  const [notes, setNotes] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const key = React.useRef(newIdempotencyKey());

  const { data: plan, isLoading } = useQuery({ queryKey: ["plan", job?.partNumber], queryFn: () => getPlan(job!.partNumber), enabled: Boolean(job) });
  const { data: progress } = useQuery({ queryKey: ["job-progress", job?.partId, "turning"], queryFn: () => jobProgress(job!.partId, "turning"), enabled: Boolean(job) });
  const rows = (plan ?? []).filter((c) => (type === "first_run" ? c.isFirstRun : c.isTight));

  const resultFor = (id: string, spec: { nominal: number; lowerTol: number; upperTol: number }): ToleranceResult | null => {
    const raw = values[id]?.measured?.replace(",", ".");
    if (!raw || Number.isNaN(Number(raw))) return null;
    return evaluate(Number(raw), spec, warnFraction);
  };
  const results = rows.map((c) => resultFor(c.id, c));
  const fails = results.filter((r) => r === "fail").length;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const measurements = rows
      .filter((c) => (values[c.id]?.measured ?? "").trim() !== "")
      .map((c) => ({
        characteristicId: c.id,
        measured: values[c.id]!.measured.replace(",", "."),
        instrument: values[c.id]!.instrument || c.instrument,
        note: values[c.id]!.note || undefined,
      }));
    start(async () => {
      const res = await recordInspection({
        type,
        workOrderId: job?.workOrderId,
        partId: job?.partId,
        machineId,
        setupId,
        toolId,
        pieceNumber: piece,
        notes,
        measurements,
        idempotencyKey: key.current,
      });
      if (!res.ok) {
        setError(res.error);
        // Map measurement indexes back to characteristic ids.
        const mapped: Record<string, string> = {};
        for (const [k, msg] of Object.entries(res.fieldErrors ?? {})) {
          const m = /^measurements\.(\d+)\.(\w+)$/.exec(k);
          if (m) mapped[`${measurements[Number(m[1])]?.characteristicId}.${m[2]}`] = msg;
          else mapped[k] = msg;
        }
        setErrors(mapped);
        return;
      }
      toast.success(res.message ?? "Saved");
      router.push(`/turning/inspection/${res.data.id}`);
    });
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      {error ? <FormAlert>{error}</FormAlert> : null}
      <div className="grid grid-cols-2 gap-1 rounded-md bg-surface p-1" role="radiogroup" aria-label="Inspection type">
        {([
          ["first_run", "First run"],
          ["tight_tolerance", "Tight-tolerance check"],
        ] as const).map(([k, label]) => (
          <button key={k} type="button" role="radio" aria-checked={type === k} onClick={() => setType(k)} className={cn("h-11 rounded-sm text-sm font-medium", type === k ? "bg-canvas shadow-sm" : "text-muted")}>
            {label}
          </button>
        ))}
      </div>

      <Field label="Job" htmlFor="insp-job" error={errors.partId} required>
        <JobPicker id="insp-job" value={job} onChange={setJob} recent={recent} />
      </Field>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Setup" htmlFor="insp-setup" className="col-span-2">
          <NativeSelect id="insp-setup" value={setupId} onChange={(e) => setSetupId(e.target.value)}>
            <option value="">No setup</option>
            {progress?.setups.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Machine" htmlFor="insp-machine">
          <NativeSelect id="insp-machine" value={machineId} onChange={(e) => setMachineId(e.target.value)}>
            {machines.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Piece no." htmlFor="insp-piece" error={errors.pieceNumber} required>
          <NumberInput id="insp-piece" integer value={piece} onChange={(e) => setPiece(e.target.value.replace(/\D/g, ""))} />
        </Field>
        <Field label="Tool (optional)" htmlFor="insp-tool" className="col-span-2 sm:col-span-4">
          <NativeSelect id="insp-tool" value={toolId} onChange={(e) => setToolId(e.target.value)}>
            <option value="">—</option>
            {tools.filter((t) => !t.machine_id || t.machine_id === machineId).map((t) => <option key={t.id} value={t.id}>{t.station} · {t.description}</option>)}
          </NativeSelect>
        </Field>
      </div>

      {job ? (
        isLoading ? (
          <Skeleton className="h-40" />
        ) : rows.length === 0 ? (
          <FormAlert tone="info" title={`No ${type === "first_run" ? "first-run" : "tight-tolerance"} characteristics for ${job.partNumber}`}>
            A supervisor sets up the inspection plan. <Link className="font-medium underline" href={`/turning/inspection/plan?pn=${encodeURIComponent(job.partNumber)}`}>Open the plan</Link>
          </FormAlert>
        ) : (
          <fieldset className="space-y-3">
            <legend className="mb-1 text-sm font-medium">Measurements <span className="font-normal text-muted">({job.partNumber}, inches)</span></legend>
            {rows.map((c, i) => {
              const r = results[i] ?? null;
              const lim = limits(c);
              const v = values[c.id] ?? { measured: "", note: "", instrument: "" };
              const raw = v.measured.replace(",", ".");
              const dev = raw && !Number.isNaN(Number(raw)) ? deviation(Number(raw), c) : null;
              return (
                <div key={c.id} className={cn("rounded-lg border p-3 transition-colors", r ? RESULT_STYLE[r].cls.replace(/text-\S+/, "") : "border-border")}>
                  <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                    <label htmlFor={`m-${c.id}`} className="font-medium">
                      {c.balloon ? <span className="mr-1.5 inline-flex size-5 items-center justify-center rounded-full border border-border-strong text-[11px] tabular">{c.balloon}</span> : null}
                      {c.name}
                    </label>
                    <span className="text-xs text-muted tabular">
                      {c.nominal.toFixed(4)} {formatTol(c)} · {lim.lower.toFixed(4)}–{lim.upper.toFixed(4)} · {c.instrument}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <NumberInput
                      id={`m-${c.id}`}
                      unit="in"
                      className="h-12 text-lg"
                      value={v.measured}
                      onChange={(e) => setValues({ ...values, [c.id]: { ...v, measured: e.target.value } })}
                      aria-describedby={`r-${c.id}`}
                    />
                    <div id={`r-${c.id}`} className="w-36 shrink-0 text-right" aria-live="polite">
                      {r ? <ResultPill result={r} /> : <span className="text-xs text-muted">Enter value</span>}
                      {dev !== null ? <div className="mt-0.5 text-xs text-muted tabular">{dev >= 0 ? "+" : ""}{dev.toFixed(4)}</div> : null}
                    </div>
                  </div>
                  {r === "fail" || v.note ? (
                    <Field label={r === "fail" ? "What did you do about it? (required)" : "Note"} htmlFor={`n-${c.id}`} error={errors[`${c.id}.note`]} className="mt-2">
                      <Input id={`n-${c.id}`} value={v.note} onChange={(e) => setValues({ ...values, [c.id]: { ...v, note: e.target.value } })} placeholder="Adjusted X wear +0.0002, re-measured OK" />
                    </Field>
                  ) : null}
                </div>
              );
            })}
          </fieldset>
        )
      ) : null}

      {fails > 0 ? (
        <FormAlert tone="error" title={`${fails} value${fails === 1 ? " is" : "s are"} out of tolerance`}>
          Stop and tell your supervisor. Each one needs a note and a supervisor acknowledgment.
        </FormAlert>
      ) : null}

      <Field label="Notes" htmlFor="insp-notes"><Textarea id="insp-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
      <Button type="submit" size="xl" className="w-full" loading={pending} disabled={!job || rows.length === 0}>
        Save inspection
      </Button>
    </form>
  );
}
