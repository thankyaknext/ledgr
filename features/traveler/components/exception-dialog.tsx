"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { NativeSelect, NumberInput, Textarea } from "@/components/ui/input";
import { FormAlert } from "@/components/ui/form-alert";
import { checkScan, countingFor, deriveState, routeFor, STEP_META, type Actor, type EventKind, type TravelerInput, type TravelerStep } from "../route";
import { scanTraveler } from "../actions";

const KINDS: { kind: Exclude<EventKind, "confirm">; label: string; help: string }[] = [
  { kind: "close_step", label: "Close a step short", help: "Mark the step done with fewer pieces than ordered (scrap, short material, customer change)." },
  { kind: "reverse", label: "Undo a confirmation", help: "Take back a confirm made by mistake. The original stays in the history." },
  { kind: "override", label: "Override the route", help: "Confirm a step out of order or above the limit. Use only when the paper trail can't be followed." },
];

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/** Supervisor-only corrections. Each one needs a reason and shows as an Exception in the history. */
export function ExceptionDialog({ workOrderId, shortId, input, actor }: { workOrderId: string; shortId: string; input: TravelerInput; actor: Actor }) {
  const router = useRouter();
  const route = routeFor(input);
  const state = deriveState(input);
  const [open, setOpen] = React.useState(false);
  const [kind, setKind] = React.useState<Exclude<EventKind, "confirm">>("close_step");
  const [step, setStep] = React.useState<TravelerStep>(state.find((s) => !s.done)?.step ?? route[0]!);
  const [qty, setQty] = React.useState("");
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const eventId = React.useRef(newId());
  const pieces = countingFor(step, input) === "pieces";
  const needsQty = pieces && kind !== "close_step";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const q = needsQty ? (qty === "" ? null : Number(qty)) : null;
    if (needsQty && q === null) return setError("Enter how many pieces.");
    const pre = checkScan(input, actor, { step, kind, quantity: q, reason });
    if (!pre.ok) return setError(pre.message);
    start(async () => {
      try {
        const res = await scanTraveler({ work_order_id: workOrderId, step, kind, quantity: q ?? "", reason, client_event_id: eventId.current, source: "manual" }, shortId);
        if (!res.ok) return setError(res.error);
        eventId.current = newId();
        toast.success("Saved. It shows as an exception in the history.");
        setOpen(false);
        setQty("");
        setReason("");
        router.refresh();
      } catch {
        setError("Not saved. Check your connection and try again (it will only be saved once).");
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="secondary"><ShieldAlert /> Supervisor action</Button>
      </DialogTrigger>
      <DialogContent title="Supervisor action">
        <form className="space-y-4" noValidate onSubmit={submit}>
          {error ? <FormAlert>{error}</FormAlert> : null}
          <Field label="What" htmlFor="x-kind" hint={KINDS.find((k) => k.kind === kind)!.help}>
            <NativeSelect id="x-kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
              {KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Step" htmlFor="x-step">
            <NativeSelect id="x-step" value={step} onChange={(e) => setStep(e.target.value as TravelerStep)}>
              {route.map((s) => <option key={s} value={s}>{STEP_META[s].label}</option>)}
            </NativeSelect>
          </Field>
          {needsQty ? (
            <Field label="Pieces" htmlFor="x-qty" required>
              <NumberInput id="x-qty" integer unit="pcs" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ""))} />
            </Field>
          ) : null}
          <Field label="Reason" htmlFor="x-reason" required hint="Kept with the record and shown to everyone who opens the traveler.">
            <Textarea id="x-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={pending}>Save</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
