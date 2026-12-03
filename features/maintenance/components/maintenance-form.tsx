"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Camera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, NumberInput, Textarea } from "@/components/ui/input";
import { FormAlert } from "@/components/ui/form-alert";
import { createClient } from "@/lib/supabase/client";
import { cn, newIdempotencyKey } from "@/lib/utils";
import { MAINTENANCE_TYPES, MAINTENANCE_TYPE_LABEL } from "../schema";
import { logMaintenance } from "../actions";

export function MaintenanceForm({ orgId, machines, today, defaultMachineId }: { orgId: string; machines: { id: string; name: string; status: string }[]; today: string; defaultMachineId?: string }) {
  const router = useRouter();
  const [machineId, setMachineId] = React.useState(defaultMachineId ?? machines[0]?.id ?? "");
  const [type, setType] = React.useState<(typeof MAINTENANCE_TYPES)[number]>("repair");
  const [performedOn, setPerformedOn] = React.useState(today);
  const [description, setDescription] = React.useState("");
  const [downtime, setDowntime] = React.useState("0");
  const [photo, setPhoto] = React.useState<File | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const key = React.useRef(newIdempotencyKey());

  return (
    <form
      className="space-y-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          let photoPath: string | undefined;
          if (photo) {
            if (photo.size > 10 * 1024 * 1024) return setError("The photo is larger than 10 MB.");
            const ext = (photo.name.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
            photoPath = `${orgId}/maintenance/${crypto.randomUUID()}.${ext}`;
            const { error: upErr } = await createClient().storage.from("shop-photos").upload(photoPath, photo, { contentType: photo.type || "image/jpeg" });
            if (upErr) return setError("The photo could not be uploaded. Try again or save without it.");
          }
          const res = await logMaintenance({ machineId, performedOn, type, description, downtimeMinutes: downtime || "0", photoPath, idempotencyKey: key.current });
          if (!res.ok) {
            setError(res.error);
            setErrors(res.fieldErrors ?? {});
            return;
          }
          toast.success(res.message ?? "Saved");
          key.current = newIdempotencyKey();
          setDescription("");
          setDowntime("0");
          setPhoto(null);
          router.refresh();
        });
      }}
    >
      {error ? <FormAlert>{error}</FormAlert> : null}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Machine" htmlFor="mt-machine" error={errors.machineId} required>
          <NativeSelect id="mt-machine" value={machineId} onChange={(e) => setMachineId(e.target.value)}>
            {machines.map((m) => <option key={m.id} value={m.id}>{m.name}{m.status === "crashed" ? " (crashed)" : m.status === "maintenance" || m.status === "down" ? " (down for maintenance)" : ""}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Date" htmlFor="mt-date" error={errors.performedOn}>
          <Input id="mt-date" type="date" value={performedOn} max={today} onChange={(e) => setPerformedOn(e.target.value)} />
        </Field>
      </div>
      <fieldset>
        <legend className="mb-1.5 text-sm font-medium">Type</legend>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
          {MAINTENANCE_TYPES.map((t) => (
            <label key={t} className={cn("flex h-11 cursor-pointer items-center justify-center rounded-md border text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus", type === t ? "border-accent bg-accent-soft font-medium text-accent" : "border-border-strong hover:bg-surface")}>
              <input type="radio" name="mt-type" className="sr-only" checked={type === t} onChange={() => setType(t)} />
              {MAINTENANCE_TYPE_LABEL[t]}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="What was done" htmlFor="mt-desc" error={errors.description} required>
        <Textarea id="mt-desc" rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Replaced way-lube pump filter. Checked pressure: 1.2 bar." />
      </Field>
      <div className="grid grid-cols-2 items-end gap-3">
        <Field label="Downtime" htmlFor="mt-down" error={errors.downtimeMinutes}>
          <NumberInput id="mt-down" integer unit="min" value={downtime} onChange={(e) => setDowntime(e.target.value.replace(/\D/g, ""))} />
        </Field>
        <div>
          <input id="mt-photo" type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
          <Button asChild variant="secondary" className="w-full">
            <label htmlFor="mt-photo" className="cursor-pointer"><Camera /> {photo ? "Photo added" : "Add photo"}</label>
          </Button>
        </div>
      </div>
      <Button type="submit" size="xl" className="w-full" loading={pending}>Log maintenance</Button>
    </form>
  );
}
