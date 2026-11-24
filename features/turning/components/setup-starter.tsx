"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, FilePlus2, History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect } from "@/components/ui/input";
import { FormAlert } from "@/components/ui/form-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { JobPicker } from "@/features/production/components/job-picker";
import type { JobOption } from "@/features/production/queries";
import { lastSetupsFor, reuseSetup, startBlankSetup } from "../setup-actions";

export function SetupStarter({ recent, machines, initialJob }: { recent: JobOption[]; machines: { id: string; name: string }[]; initialJob: JobOption | null }) {
  const router = useRouter();
  const [job, setJob] = React.useState<JobOption | null>(initialJob);
  const [machineId, setMachineId] = React.useState(machines[0]?.id ?? "");
  const [operation, setOperation] = React.useState("OP10");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const { data: previous, isLoading } = useQuery({
    queryKey: ["last-setups", job?.partNumber],
    queryFn: () => lastSetupsFor(job!.partNumber),
    enabled: Boolean(job),
  });
  const last = previous?.[0];

  const go = (fn: () => Promise<{ ok: true; data: { id: string }; message?: string } | { ok: false; error: string }>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (!res.ok) return setError(res.error);
      if (res.message) toast.success(res.message);
      router.push(`/turning/setups/${res.data.id}`);
    });

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {error ? <FormAlert>{error}</FormAlert> : null}
      <Field label="Job" htmlFor="setup-job" required>
        <JobPicker id="setup-job" value={job} onChange={setJob} recent={recent} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Machine" htmlFor="setup-machine">
          <NativeSelect id="setup-machine" value={machineId} onChange={(e) => setMachineId(e.target.value)}>
            {machines.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </NativeSelect>
        </Field>
        <Field label="Operation" htmlFor="setup-op">
          <Input id="setup-op" value={operation} onChange={(e) => setOperation(e.target.value)} />
        </Field>
      </div>

      {job ? (
        isLoading ? (
          <Skeleton className="h-32" />
        ) : last ? (
          <div className="rounded-lg border border-accent/30 bg-accent-soft/50 p-4">
            <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-accent"><History className="size-4" aria-hidden /> Last setup used for {job.partNumber}</div>
            <div className="text-sm">
              {last.operation} v{last.version} · {last.machineName ?? "no machine"} · {last.setupDate} · by {last.setUpBy} on {last.workOrderNumber}
            </div>
            <div className="text-sm text-muted">
              Program {last.programName ?? "—"}{last.programRevision ? ` rev ${last.programRevision}` : ""}
              {last.durationMin !== null ? ` · setup took ${last.durationMin} min` : ""}
            </div>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <Button size="lg" className="sm:flex-1" loading={pending} onClick={() => go(() => reuseSetup(last.id, job.workOrderId, job.partId, machineId))}>
                <Copy aria-hidden /> Reuse this setup
              </Button>
              <Button size="lg" variant="secondary" disabled={pending} onClick={() => go(() => startBlankSetup({ workOrderId: job.workOrderId, partId: job.partId, machineId, operation }))}>
                <FilePlus2 aria-hidden /> Start blank
              </Button>
            </div>
            {previous && previous.length > 1 ? (
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer text-muted">Older setups ({previous.length - 1})</summary>
                <ul className="mt-2 space-y-1.5">
                  {previous.slice(1).map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-2">
                      <span>{p.operation} v{p.version} · {p.machineName ?? "—"} · {p.setupDate} · {p.workOrderNumber}</span>
                      <Button size="sm" variant="ghost" onClick={() => go(() => reuseSetup(p.id, job.workOrderId, job.partId, machineId))}>Reuse</Button>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </div>
        ) : (
          <div className="rounded-lg border border-border p-4">
            <p className="text-sm text-muted">No previous setup for {job.partNumber}. Start a new one; next time it can be reused in one tap.</p>
            <Button size="lg" className="mt-3 w-full" loading={pending} onClick={() => go(() => startBlankSetup({ workOrderId: job.workOrderId, partId: job.partId, machineId, operation }))}>
              <FilePlus2 aria-hidden /> Start setup
            </Button>
          </div>
        )
      ) : null}
    </div>
  );
}
