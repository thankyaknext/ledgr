"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { NumberInput, Textarea } from "@/components/ui/input";
import { FormAlert } from "@/components/ui/form-alert";
import { setPiecesOverride } from "../tool-actions";

export function OverrideButton({ id, computed, override }: { id: string; computed: number; override: number | null }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [value, setValue] = React.useState(override === null ? "" : String(override));
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button variant="ghost" size="sm">Adjust</Button></DialogTrigger>
      <DialogContent title="Adjust pieces on this edge" description={`Automatic count from production logs: ${computed}.`}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await setPiecesOverride({ id, piecesOverride: value, reason });
              if (!res.ok) return setError(res.error);
              toast.success(res.message ?? "Saved");
              setOpen(false);
              router.refresh();
            });
          }}
        >
          {error ? <FormAlert>{error}</FormAlert> : null}
          <Field label="Pieces (blank = automatic)" htmlFor={`ov-${id}`}>
            <NumberInput id={`ov-${id}`} integer value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))} placeholder={String(computed)} />
          </Field>
          <Field label="Reason" htmlFor={`ovr-${id}`} required>
            <Textarea id={`ovr-${id}`} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <Button type="submit" className="w-full" size="lg" loading={pending}>Save</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
