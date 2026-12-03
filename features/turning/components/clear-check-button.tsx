"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { FormAlert } from "@/components/ui/form-alert";
import { clearMachineCheck } from "../checklist-actions";

export function ClearCheckButton({ checkId, machineName, problem }: { checkId: string; machineName: string; problem: string | null }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [note, setNote] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="lg" className="w-full"><ShieldCheck aria-hidden /> Clear to run</Button>
      </DialogTrigger>
      <DialogContent title={`Clear ${machineName} to run`} description="Only clear it once the problem is fixed or safe to run with. Your name and note are recorded.">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            start(async () => {
              const res = await clearMachineCheck(checkId, note);
              if (!res.ok) return setError(res.error);
              toast.success(res.message ?? "Cleared");
              setOpen(false);
              router.refresh();
            });
          }}
        >
          {problem ? <FormAlert tone="warning" title="Reported problem">{problem}</FormAlert> : null}
          {error ? <FormAlert>{error}</FormAlert> : null}
          <Field label="What was done?" htmlFor={`clear-${checkId}`} required>
            <Textarea id={`clear-${checkId}`} rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Replaced conveyor fuse, tested forward and reverse." />
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={pending} disabled={note.trim().length < 3}>Clear to run</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
