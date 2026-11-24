"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, NumberInput } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { FormAlert } from "@/components/ui/form-alert";
import { INSTRUMENTS } from "../schema";
import { saveCharacteristic } from "../inspection-actions";

export interface CharV {
  id?: string;
  part_number: string;
  balloon: string;
  name: string;
  nominal: string;
  lower_tol: string;
  upper_tol: string;
  instrument: string;
  is_first_run: boolean;
  is_tight_tolerance: boolean;
  check_every_n: string;
  sort_order: string;
  active: boolean;
}

export function CharacteristicDialog({ partNumber, initial, nextOrder }: { partNumber: string; initial?: CharV; nextOrder: number }) {
  const router = useRouter();
  const blank: CharV = { part_number: partNumber, balloon: String(nextOrder), name: "", nominal: "", lower_tol: "", upper_tol: "", instrument: "caliper", is_first_run: true, is_tight_tolerance: false, check_every_n: "", sort_order: String(nextOrder), active: true };
  const [open, setOpen] = React.useState(false);
  const [v, setV] = React.useState<CharV>(initial ?? blank);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const set = <K extends keyof CharV>(k: K, val: CharV[K]) => setV((s) => ({ ...s, [k]: val }));
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o && !initial) setV(blank); }}>
      <DialogTrigger asChild>{initial ? <Button variant="ghost" size="sm"><Pencil /> Edit</Button> : <Button><Plus /> Add characteristic</Button>}</DialogTrigger>
      <DialogContent title={initial ? `Edit ${initial.name}` : `Add to ${partNumber}`} description="Tolerances are signed offsets from nominal, in inches.">
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await saveCharacteristic(v);
              if (!res.ok) { setError(res.error); setErrors(res.fieldErrors ?? {}); return; }
              toast.success(res.message ?? "Saved");
              setOpen(false);
              router.refresh();
            });
          }}
        >
          {error ? <FormAlert>{error}</FormAlert> : null}
          <div className="grid grid-cols-[80px_1fr] gap-3">
            <Field label="Balloon" htmlFor="c-bal"><Input id="c-bal" value={v.balloon} onChange={(e) => set("balloon", e.target.value)} /></Field>
            <Field label="Name" htmlFor="c-name" error={errors.name} required><Input id="c-name" value={v.name} onChange={(e) => set("name", e.target.value)} placeholder="Rod OD" /></Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Nominal" htmlFor="c-nom" error={errors.nominal} required><NumberInput id="c-nom" unit="in" value={v.nominal} onChange={(e) => set("nominal", e.target.value)} /></Field>
            <Field label="Upper tol." htmlFor="c-up" error={errors.upper_tol} required><NumberInput id="c-up" value={v.upper_tol} onChange={(e) => set("upper_tol", e.target.value)} placeholder="+0.002" /></Field>
            <Field label="Lower tol." htmlFor="c-lo" error={errors.lower_tol} required><NumberInput id="c-lo" value={v.lower_tol} onChange={(e) => set("lower_tol", e.target.value.replace(/^(?!-)(\d)/, "-$1"))} placeholder="-0.001" /></Field>
          </div>
          <Field label="Instrument" htmlFor="c-inst">
            <NativeSelect id="c-inst" value={v.instrument} onChange={(e) => set("instrument", e.target.value)}>
              {INSTRUMENTS.map((i) => <option key={i} value={i}>{i}</option>)}
            </NativeSelect>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex min-h-11 items-center justify-between rounded-md border border-border px-3">
              <label htmlFor="c-fr" className="text-sm font-medium">First run</label>
              <Switch id="c-fr" checked={v.is_first_run} onCheckedChange={(c) => set("is_first_run", c)} />
            </div>
            <div className="flex min-h-11 items-center justify-between rounded-md border border-border px-3">
              <label htmlFor="c-tt" className="text-sm font-medium">Tight tolerance</label>
              <Switch id="c-tt" checked={v.is_tight_tolerance} onCheckedChange={(c) => set("is_tight_tolerance", c)} />
            </div>
          </div>
          {errors.is_first_run ? <p className="text-xs font-medium text-danger" role="alert">{errors.is_first_run}</p> : null}
          {v.is_tight_tolerance ? (
            <Field label="Remind every" htmlFor="c-n" hint="Operators get a reminder after this many pieces.">
              <NumberInput id="c-n" integer unit="pcs" value={v.check_every_n} onChange={(e) => set("check_every_n", e.target.value.replace(/\D/g, ""))} />
            </Field>
          ) : null}
          <div className="flex min-h-11 items-center justify-between rounded-md border border-border px-3">
            <label htmlFor="c-active" className="text-sm font-medium">Active</label>
            <Switch id="c-active" checked={v.active} onCheckedChange={(c) => set("active", c)} />
          </div>
          <Button type="submit" size="lg" className="w-full" loading={pending}>Save</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
