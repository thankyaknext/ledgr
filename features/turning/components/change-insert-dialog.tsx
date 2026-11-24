"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, NumberInput, Textarea } from "@/components/ui/input";
import { FormAlert } from "@/components/ui/form-alert";
import { cn, newIdempotencyKey } from "@/lib/utils";
import { JobPicker } from "@/features/production/components/job-picker";
import type { JobOption } from "@/features/production/queries";
import { CHANGE_REASONS, CHANGE_REASON_LABEL } from "../schema";
import { logInsertChange } from "../tool-actions";

export interface ToolForChange {
  id: string;
  station: string;
  description: string;
  defaultInsert: string | null;
  edgesPerInsert: number;
  machineName: string;
}

export interface CurrentInsert {
  designation: string;
  grade: string | null;
  noseRadius: number | null;
  edgeNumber: number;
  edgesTotal: number;
  piecesRun: number;
}

export function ChangeInsertDialog({ tool, current, recent, defaultJob, size = "md" }: { tool: ToolForChange; current: CurrentInsert | null; recent: JobOption[]; defaultJob: JobOption | null; size?: "md" | "sm" }) {
  const router = useRouter();
  const canIndex = current !== null && current.edgeNumber < current.edgesTotal;
  const initial = () => ({
    kind: (canIndex ? "index" : "new_insert") as "index" | "new_insert",
    insertDesignation: current?.designation ?? tool.defaultInsert ?? "",
    grade: current?.grade ?? "",
    noseRadius: current?.noseRadius != null ? String(current.noseRadius) : "",
    edgeNumber: canIndex ? String(current!.edgeNumber + 1) : "1",
    edgesTotal: String(current?.edgesTotal ?? tool.edgesPerInsert),
    reason: "worn" as (typeof CHANGE_REASONS)[number],
    piecesOverride: "",
    notes: "",
  });
  const [open, setOpen] = React.useState(false);
  const [v, setV] = React.useState(initial);
  const [job, setJob] = React.useState<JobOption | null>(defaultJob);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const key = React.useRef(newIdempotencyKey());

  const setKind = (kind: "index" | "new_insert") =>
    setV((s) => ({ ...s, kind, edgeNumber: kind === "index" && current ? String(Math.min(current.edgeNumber + 1, current.edgesTotal)) : "1" }));

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) {
          setV(initial());
          setError(null);
          setErrors({});
          key.current = newIdempotencyKey();
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant={size === "sm" ? "secondary" : "primary"} size={size === "sm" ? "sm" : "md"}>
          <RefreshCw /> Change insert
        </Button>
      </DialogTrigger>
      <DialogContent title={`${tool.station} · ${tool.description}`} description={`${tool.machineName}${current ? ` · ${current.piecesRun} pcs on current edge` : ""}`}>
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            start(async () => {
              const res = await logInsertChange({ ...v, toolId: tool.id, workOrderId: job?.workOrderId, partId: job?.partId, idempotencyKey: key.current });
              if (!res.ok) {
                setError(res.error);
                setErrors(res.fieldErrors ?? {});
                return;
              }
              toast.success(res.message ?? "Saved");
              setOpen(false);
              router.refresh();
            });
          }}
        >
          {error ? <FormAlert>{error}</FormAlert> : null}
          <div className="grid grid-cols-2 gap-1 rounded-md bg-surface p-1" role="radiogroup" aria-label="Change type">
            {([
              ["index", "Index to next edge"],
              ["new_insert", "New insert"],
            ] as const).map(([k, label]) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={v.kind === k}
                disabled={k === "index" && !canIndex}
                onClick={() => setKind(k)}
                className={cn("h-11 rounded-sm text-sm font-medium disabled:opacity-40", v.kind === k ? "bg-canvas shadow-sm" : "text-muted")}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Insert" htmlFor="ic-des" error={errors.insertDesignation} required>
              <Input id="ic-des" value={v.insertDesignation} onChange={(e) => setV({ ...v, insertDesignation: e.target.value })} placeholder="CNMG 432" />
            </Field>
            <Field label="Grade / coating" htmlFor="ic-grade">
              <Input id="ic-grade" value={v.grade} onChange={(e) => setV({ ...v, grade: e.target.value })} />
            </Field>
            <Field label="Nose radius" htmlFor="ic-nose" error={errors.noseRadius}>
              <NumberInput id="ic-nose" unit="in" value={v.noseRadius} onChange={(e) => setV({ ...v, noseRadius: e.target.value })} placeholder="0.0313" />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Edge" htmlFor="ic-edge" error={errors.edgeNumber}>
                <NumberInput id="ic-edge" integer value={v.edgeNumber} onChange={(e) => setV({ ...v, edgeNumber: e.target.value.replace(/\D/g, "") })} />
              </Field>
              <Field label="of" htmlFor="ic-edges">
                <NumberInput id="ic-edges" integer value={v.edgesTotal} onChange={(e) => setV({ ...v, edgesTotal: e.target.value.replace(/\D/g, "") })} />
              </Field>
            </div>
          </div>
          <Field label="Why was it changed?" htmlFor="ic-reason">
            <NativeSelect id="ic-reason" value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value as (typeof CHANGE_REASONS)[number] })}>
              {CHANGE_REASONS.map((r) => <option key={r} value={r}>{CHANGE_REASON_LABEL[r]}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Changed on job" htmlFor="ic-job" hint="Optional. Pieces per edge are counted from production logs on this machine.">
            <JobPicker id="ic-job" value={job} onChange={setJob} recent={recent} />
          </Field>
          <Field label="Pieces on the old edge (override)" htmlFor="ic-over" hint="Leave blank to use the automatic count.">
            <NumberInput id="ic-over" integer value={v.piecesOverride} onChange={(e) => setV({ ...v, piecesOverride: e.target.value.replace(/\D/g, "") })} placeholder={current ? String(current.piecesRun) : ""} />
          </Field>
          <Field label="Note" htmlFor="ic-notes">
            <Textarea id="ic-notes" rows={2} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={pending}>Save change</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
