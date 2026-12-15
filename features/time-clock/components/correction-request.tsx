"use client";
import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { toast } from "sonner";
import { FilePen } from "lucide-react";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { FormAlert } from "@/components/ui/form-alert";
import { toLocalInput } from "@/lib/time/duration";
import { correctionRequestSchema } from "../schema";
import { requestCorrection } from "../actions";

type In = z.input<typeof correctionRequestSchema>;

export function CorrectionRequestButton({
  timezone,
  entry,
  compact,
}: {
  timezone: string;
  entry?: { id: string; clockIn: string; clockOut: string | null };
  compact?: boolean;
}) {
  const [open, setOpen] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const { register, handleSubmit, formState, reset } = useForm<In>({
    resolver: zodResolver(correctionRequestSchema),
    defaultValues: {
      entryId: entry?.id,
      clockIn: toLocalInput(entry?.clockIn, timezone),
      clockOut: toLocalInput(entry?.clockOut, timezone),
      reason: "",
    },
  });
  const onSubmit = handleSubmit((v) =>
    start(async () => {
      const res = await requestCorrection(v);
      if (!res.ok) return setError(res.error);
      toast.success(res.message ?? "Request sent.");
      setOpen(false);
      reset();
    }),
  );
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {compact ? (
          <Button variant="ghost" size="sm" aria-label="Fix: request a correction for this entry">
            <FilePen /> <span className="hidden sm:inline">Fix</span>
          </Button>
        ) : (
          <Button variant="secondary"><FilePen /> Missed punch</Button>
        )}
      </DialogTrigger>
      <DialogContent
        title={entry ? "Request a correction" : "Report a missed punch"}
        description="Your supervisor reviews the request. Original times are always kept."
      >
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {error ? <FormAlert>{error}</FormAlert> : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Clock in" htmlFor="req-in" error={formState.errors.clockIn?.message} required>
              <Input id="req-in" type="datetime-local" {...register("clockIn")} />
            </Field>
            <Field label="Clock out" htmlFor="req-out" error={formState.errors.clockOut?.message} required={!entry}>
              <Input id="req-out" type="datetime-local" {...register("clockOut")} />
            </Field>
          </div>
          <Field label="What happened?" htmlFor="req-reason" error={formState.errors.reason?.message} required>
            <Textarea id="req-reason" placeholder="Forgot to clock out at 3:30 pm" {...register("reason")} />
          </Field>
          <Button type="submit" className="w-full" size="lg" loading={pending}>Send request</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
