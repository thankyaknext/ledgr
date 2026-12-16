"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Info, Scissors } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, NumberInput, Textarea } from "@/components/ui/input";
import { FormAlert } from "@/components/ui/form-alert";
import { StickyActionBar } from "@/components/workspace/section";
import { cn } from "@/lib/utils";
import { availableConfirms, canConfirm, checkScan, deriveState, STEP_META, type Actor, type TravelerInput, type TravelerStep } from "../route";
import { scanTraveler } from "../actions";

export interface MachineOption {
  id: string;
  name: string;
  department: string;
}

interface Props {
  workOrderId: string;
  shortId: string;
  input: TravelerInput;
  actor: Actor;
  machines: MachineOption[];
  today: string;
  source: "traveler_qr" | "manual";
  requireHeatLot: boolean;
  requireCarrier: boolean;
}

type Form = {
  quantity: string;
  scrap_quantity: string;
  machine_id: string;
  location: string;
  material_text: string;
  heat_lot: string;
  supplier: string;
  condition: string;
  carrier: string;
  tracking_number: string;
  ship_date: string;
  comment: string;
};

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/** What the signed-in person can confirm right now, with one big button. */
export function ScanPanel({ workOrderId, shortId, input, actor, machines, today, source, requireHeatLot, requireCarrier }: Props) {
  const router = useRouter();
  const state = React.useMemo(() => deriveState(input), [input]);
  const options = React.useMemo(() => availableConfirms(input, actor), [input, actor]);
  const [step, setStep] = React.useState<TravelerStep | null>(options[0] ?? null);
  React.useEffect(() => {
    if (!step || !options.includes(step)) setStep(options[0] ?? null);
  }, [options, step]);

  const s = state.find((x) => x.step === step) ?? null;
  const remaining = s ? Math.max(0, (s.cap ?? input.ordered) - s.total) : 0;
  const blank = React.useCallback(
    (): Form => ({
      quantity: s && s.counting === "pieces" && remaining > 0 ? String(s.cap === null ? Math.max(0, input.ordered - s.total) || "" : remaining) : "",
      scrap_quantity: "",
      machine_id: "",
      location: "",
      material_text: "",
      heat_lot: "",
      supplier: "",
      condition: "",
      carrier: "",
      tracking_number: "",
      ship_date: today,
      comment: "",
    }),
    [s, remaining, input.ordered, today],
  );
  const [f, setF] = React.useState<Form>(blank);
  React.useEffect(() => setF(blank()), [step, blank]);
  // One id per scan: a retry after a dropped connection is saved once.
  const eventId = React.useRef(newId());
  const [error, setError] = React.useState<string | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [pending, start] = React.useTransition();
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));

  if (!step || !s) return <NothingToDo input={input} actor={actor} />;

  const meta = STEP_META[step];
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrors({});
    const qty = f.quantity === "" ? null : Number(f.quantity);
    const pre = checkScan(input, actor, { step, kind: "confirm", quantity: s.counting === "pieces" ? qty : null });
    if (!pre.ok) {
      setError(pre.message);
      if (pre.code === "quantity") setErrors({ quantity: pre.message });
      return;
    }
    start(async () => {
      try {
        const res = await scanTraveler({ ...f, work_order_id: workOrderId, step, kind: "confirm", quantity: s.counting === "pieces" ? f.quantity : "", client_event_id: eventId.current, source }, shortId);
        if (!res.ok) {
          setError(res.error);
          setErrors(res.fieldErrors ?? {});
          return;
        }
        eventId.current = newId();
        toast.success(res.data.duplicate ? "That scan was already saved." : `${meta.label}: confirmed.`);
        router.refresh();
      } catch {
        setError("Not saved. Check your connection and tap Confirm again (it will only be saved once).");
      }
    });
  };

  return (
    <form onSubmit={submit} noValidate className="rounded-[10px] border border-border bg-canvas" aria-labelledby="scan-title">
      <div className="border-b border-border px-4 py-3">
        <h2 id="scan-title" className="text-lg font-semibold tracking-tight">{meta.label}</h2>
        <p className="text-sm text-muted">{describe(step, input)}</p>
        {options.length > 1 ? (
          <div role="radiogroup" aria-label="Step to confirm" className="mt-3 flex flex-wrap gap-2">
            {options.map((o) => (
              <button
                key={o}
                type="button"
                role="radio"
                aria-checked={o === step}
                onClick={() => setStep(o)}
                className={cn(
                  "min-h-11 rounded-full border px-3 text-sm font-medium",
                  o === step ? "border-accent bg-accent-soft text-accent" : "border-border bg-canvas text-muted hover:text-text",
                )}
              >
                {STEP_META[o].label}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div className="space-y-4 px-4 py-4">
        {error ? <FormAlert>{error}</FormAlert> : null}
        <StepFields step={step} input={input} f={f} set={set} errors={errors} machines={machines} remaining={remaining} capped={s.cap !== null} requireHeatLot={requireHeatLot} requireCarrier={requireCarrier} />
        <Field label="Comment" htmlFor="t-comment">
          <Textarea id="t-comment" rows={2} value={f.comment} onChange={(e) => set("comment", e.target.value)} />
        </Field>
      </div>
      <StickyActionBar className="lg:px-4 lg:pb-4">
        <Button type="submit" size="lg" className="w-full" loading={pending}>
          <CheckCircle2 /> Confirm: {meta.label}
        </Button>
      </StickyActionBar>
    </form>
  );
}

function describe(step: TravelerStep, input: TravelerInput): string {
  switch (step) {
    case "material_received":
      return input.requiresSaw ? "Material for this job has arrived. Describe what came in." : "Pre-cut pieces for this job have arrived. Count them.";
    case "released_to_saw":
      return "The material is at the saw and cutting can start.";
    case "cut_complete":
      return `The saw has logged ${input.sawTotal} of ${input.ordered} pieces. Confirm cutting is finished.`;
    case "ready_at_workstation":
      return "Pieces are at a machine or workstation, ready to run.";
    case "received_at_milling":
      return "Pieces have arrived at milling.";
    case "received_for_shipping":
      return "Finished pieces have arrived at shipping.";
    case "shipped":
      return "Pieces have left the shop.";
  }
}

function StepFields({
  step,
  input,
  f,
  set,
  errors,
  machines,
  remaining,
  capped,
  requireHeatLot,
  requireCarrier,
}: {
  step: TravelerStep;
  input: TravelerInput;
  f: Form;
  set: <K extends keyof Form>(k: K, v: Form[K]) => void;
  errors: Record<string, string>;
  machines: MachineOption[];
  remaining: number;
  capped: boolean;
  requireHeatLot: boolean;
  requireCarrier: boolean;
}) {
  const pieces = step !== "released_to_saw" && step !== "cut_complete" && !(step === "material_received" && input.requiresSaw);
  const qty = pieces ? (
    <Field label="Pieces" htmlFor="t-qty" required error={errors.quantity} hint={capped ? `Up to ${remaining} available from the step before.` : `${input.ordered} ordered.`}>
      <NumberInput id="t-qty" integer unit="pcs" value={f.quantity} onChange={(e) => set("quantity", e.target.value.replace(/\D/g, ""))} />
    </Field>
  ) : null;

  switch (step) {
    case "material_received":
      return (
        <>
          {input.requiresSaw ? (
            <Field label="Material received" htmlFor="t-mat" required error={errors.material_text} hint="For example: 12 bars × 12 ft, 4140 HT, 3 in round.">
              <Input id="t-mat" value={f.material_text} onChange={(e) => set("material_text", e.target.value)} />
            </Field>
          ) : (
            qty
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Heat / lot" htmlFor="t-heat" required={requireHeatLot} error={errors.heat_lot}>
              <Input id="t-heat" value={f.heat_lot} onChange={(e) => set("heat_lot", e.target.value)} autoCapitalize="characters" />
            </Field>
            <Field label="Supplier" htmlFor="t-sup">
              <Input id="t-sup" value={f.supplier} onChange={(e) => set("supplier", e.target.value)} />
            </Field>
          </div>
          <Field label="Condition" htmlFor="t-cond" hint="Anything wrong with it? Leave blank if fine.">
            <Input id="t-cond" value={f.condition} onChange={(e) => set("condition", e.target.value)} />
          </Field>
        </>
      );
    case "released_to_saw":
      return null;
    case "cut_complete":
      return (
        <>
          <p className="flex items-start gap-2 rounded-lg bg-band px-3 py-2 text-sm">
            <Scissors className="mt-0.5 size-4 shrink-0 text-subtle" aria-hidden />
            <span>
              Cut pieces are counted from the Saw log, so they’re only entered once.{" "}
              <Link href="/saw" className="font-medium text-accent underline underline-offset-4">Log a cut</Link>
            </span>
          </p>
          <Field label="Scrap" htmlFor="t-scrap" hint="Pieces scrapped while cutting, if any." error={errors.scrap_quantity}>
            <NumberInput id="t-scrap" integer unit="pcs" value={f.scrap_quantity} onChange={(e) => set("scrap_quantity", e.target.value.replace(/\D/g, ""))} />
          </Field>
        </>
      );
    case "ready_at_workstation":
      return (
        <>
          {qty}
          <Field label="Machine" htmlFor="t-machine" error={errors.machine_id} hint="Or type a workstation below.">
            <NativeSelect id="t-machine" value={f.machine_id} onChange={(e) => set("machine_id", e.target.value)}>
              <option value="">Choose…</option>
              {machines.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Workstation" htmlFor="t-loc" error={errors.location}>
            <Input id="t-loc" value={f.location} onChange={(e) => set("location", e.target.value)} placeholder="Bench 2" />
          </Field>
        </>
      );
    case "received_at_milling":
      return qty;
    case "received_for_shipping":
      return (
        <>
          {qty}
          <Field label="Condition" htmlFor="t-cond" hint="Anything wrong with them? Leave blank if fine.">
            <Input id="t-cond" value={f.condition} onChange={(e) => set("condition", e.target.value)} />
          </Field>
        </>
      );
    case "shipped":
      return (
        <>
          {qty}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Carrier" htmlFor="t-carrier" required={requireCarrier} error={errors.carrier}>
              <Input id="t-carrier" value={f.carrier} onChange={(e) => set("carrier", e.target.value)} />
            </Field>
            <Field label="Tracking number" htmlFor="t-track" required={requireCarrier} error={errors.tracking_number}>
              <Input id="t-track" value={f.tracking_number} onChange={(e) => set("tracking_number", e.target.value)} />
            </Field>
          </div>
          <Field label="Ship date" htmlFor="t-date" className="sm:max-w-xs">
            <Input id="t-date" type="date" value={f.ship_date} onChange={(e) => set("ship_date", e.target.value)} />
          </Field>
        </>
      );
  }
}

/** Nothing for this person to confirm: say who's next, or why it's blocked. */
function NothingToDo({ input, actor }: { input: TravelerInput; actor: Actor }) {
  const state = deriveState(input);
  const next = state.find((s) => !s.done);
  let text: React.ReactNode;
  if (!next) text = <>Every step is done. Nothing left to confirm.</>;
  else if (!canConfirm(actor, next.step)) text = <>Next: <strong>{STEP_META[next.step].label}</strong>. That step is confirmed by {STEP_META[next.step].who}.</>;
  else {
    const c = checkScan(input, actor, { step: next.step, kind: "confirm", quantity: next.counting === "pieces" ? 1 : null });
    text = <>Next: <strong>{STEP_META[next.step].label}</strong>. {c.ok ? "" : c.message}</>;
  }
  return (
    <div role="status" className="flex items-start gap-3 rounded-[10px] border border-border bg-band px-4 py-3 text-sm">
      <Info className="mt-0.5 size-5 shrink-0 text-subtle" aria-hidden />
      <p>{text}</p>
    </div>
  );
}
