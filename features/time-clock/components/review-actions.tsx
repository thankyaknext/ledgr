"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { FormAlert } from "@/components/ui/form-alert";
import { toLocalInput } from "@/lib/time/duration";
import { correctEntry, decideRequest, reviewEntry } from "../actions";

export function ReviewActions({ entryId, timezone, clockIn, clockOut, isOwn }: { entryId: string; timezone: string; clockIn: string; clockOut: string | null; isOwn: boolean }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const [open, setOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [form, setForm] = React.useState({ clockIn: toLocalInput(clockIn, timezone), clockOut: toLocalInput(clockOut, timezone), reason: "" });

  return (
    <div className="flex shrink-0 gap-2">
      <Button
        variant="secondary"
        loading={pending && !open}
        onClick={() =>
          start(async () => {
            const res = await reviewEntry(entryId);
            if (res.ok) {
              toast.success(res.message ?? "Reviewed");
              router.refresh();
            } else toast.error(res.error);
          })
        }
      >
        <Check /> Looks fine
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button variant="secondary" disabled={isOwn} title={isOwn ? "Ask another supervisor to correct your own time" : undefined}>
            <Pencil /> Correct
          </Button>
        </DialogTrigger>
        <DialogContent title="Correct time entry" description="A reason is required. The original values stay in the audit trail.">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              setError(null);
              start(async () => {
                const res = await correctEntry({ entryId, ...form, clockOut: form.clockOut || undefined });
                if (!res.ok) return setError(res.fieldErrors ? Object.values(res.fieldErrors)[0] ?? res.error : res.error);
                toast.success(res.message ?? "Corrected");
                setOpen(false);
                router.refresh();
              });
            }}
          >
            {error ? <FormAlert>{error}</FormAlert> : null}
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Clock in" htmlFor={`ci-${entryId}`} required>
                <Input id={`ci-${entryId}`} type="datetime-local" value={form.clockIn} onChange={(e) => setForm({ ...form, clockIn: e.target.value })} />
              </Field>
              <Field label="Clock out" htmlFor={`co-${entryId}`}>
                <Input id={`co-${entryId}`} type="datetime-local" value={form.clockOut} onChange={(e) => setForm({ ...form, clockOut: e.target.value })} />
              </Field>
            </div>
            <Field label="Reason" htmlFor={`r-${entryId}`} required>
              <Textarea id={`r-${entryId}`} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Confirmed with worker: left at 3:30 pm, forgot to clock out." />
            </Field>
            <Button type="submit" className="w-full" size="lg" loading={pending}>Save correction</Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export function RequestDecision({ requestId, isOwn }: { requestId: string; isOwn: boolean }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  const decide = (approve: boolean) =>
    start(async () => {
      const res = await decideRequest(requestId, approve);
      if (res.ok) {
        toast.success(res.message ?? "Done");
        router.refresh();
      } else toast.error(res.error);
    });
  return (
    <div className="flex shrink-0 gap-2">
      <Button variant="secondary" onClick={() => decide(false)} disabled={pending || isOwn}><X /> Reject</Button>
      <Button onClick={() => decide(true)} loading={pending} disabled={isOwn}><Check /> Approve</Button>
    </div>
  );
}
