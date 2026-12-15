"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Check, Circle, AlertTriangle } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { FormAlert } from "@/components/ui/form-alert";
import { cn } from "@/lib/utils";
import { Chip, StatusChip, toneClasses } from "@/components/workspace/chip";
import { CalcFooter } from "@/components/workspace/section";
import { CHECKLIST_STATE, MACHINE_STATUS } from "@/lib/chips";
import { FLOOR_STATUSES, MACHINE_STATUS_LABEL, type MachineStatus } from "@/lib/machines";
import { setMachineStatus } from "../machine-status-actions";

export interface BoardMachine {
  id: string;
  name: string;
  model: string | null;
  status: MachineStatus;
  statusNote: string | null;
  statusChangedBy: string | null;
  statusChangedAt: string | null;
  check: { done: boolean; blocked: boolean; checkedBy: string | null; checkedAt: string | null } | null;
}

/* Out-of-service tiles take a light wash of their status hue. */
const TILE_WASH: Record<string, string> = {
  crashed: "border-chip-red-bd bg-chip-red-bg/45",
  maintenance: "border-chip-orange-bd bg-chip-orange-bg/45",
};

function CheckBadge({ m }: { m: BoardMachine }) {
  const base = "flex size-12 shrink-0 items-center justify-center rounded-full transition-[transform,color,border-color] duration-150 active:scale-95 sm:size-[52px]";
  if (m.check?.blocked) {
    return (
      <Link href={`/turning/checklist/${m.id}`} className={cn(base, "bg-danger-strong text-on-strong")} aria-label={`${m.name}: checklist problem, blocked. View`}>
        <AlertTriangle className="size-7" aria-hidden />
      </Link>
    );
  }
  if (m.check?.done) {
    return (
      <Link href={`/turning/checklist/${m.id}`} className={cn(base, "bg-success-strong text-on-strong")} aria-label={`${m.name}: checklist done. View`}>
        <Check className="size-8" strokeWidth={3} aria-hidden />
      </Link>
    );
  }
  return (
    <Link
      href={`/turning/checklist/${m.id}`}
      className={cn(base, "border-2 border-dashed border-border-strong bg-canvas text-subtle hover:border-accent hover:text-accent")}
      aria-label={`${m.name}: checklist not done. Start checklist`}
    >
      <Circle className="size-6" aria-hidden />
    </Link>
  );
}

export function LatheBoard({ machines, isSupervisor, timezone }: { machines: BoardMachine[]; isSupervisor: boolean; timezone: string }) {
  const router = useRouter();
  const [pendingChange, setPendingChange] = React.useState<{ machine: BoardMachine; status: (typeof FLOOR_STATUSES)[number] } | null>(null);
  const [note, setNote] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const time = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: timezone });

  const counts = {
    checked: machines.filter((m) => m.check?.done && !m.check.blocked).length,
    blocked: machines.filter((m) => m.check?.blocked).length,
    crashed: machines.filter((m) => m.status === "crashed").length,
    maintenance: machines.filter((m) => m.status === "maintenance" || m.status === "down").length,
  };

  function choose(m: BoardMachine, status: (typeof FLOOR_STATUSES)[number]) {
    if (status === m.status) return;
    setNote("");
    setError(null);
    setPendingChange({ machine: m, status });
  }

  function confirm() {
    if (!pendingChange) return;
    start(async () => {
      const res = await setMachineStatus({ machineId: pendingChange.machine.id, status: pendingChange.status, note: note || undefined });
      if (!res.ok) return setError(res.error);
      toast.success(`${pendingChange.machine.name}: ${res.message ?? "Saved"}`);
      setPendingChange(null);
      router.refresh();
    });
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-1.5" aria-label="Summary">
        <Chip tone="green" dot>{counts.checked} of {machines.length} checked</Chip>
        {counts.blocked ? <Chip tone="red" dot>{counts.blocked} blocked by a problem</Chip> : null}
        {counts.crashed ? <Chip tone="red" dot>{counts.crashed} crashed</Chip> : null}
        {counts.maintenance ? <Chip tone="orange" dot>{counts.maintenance} down for maintenance</Chip> : null}
      </div>

      <ul aria-label="Lathes" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 xl:grid-cols-4">
        {machines.map((m) => {
          const key = m.status === "down" ? "maintenance" : m.status;
          const spec = MACHINE_STATUS[key];
          const out = m.status !== "active";
          const checkSpec = m.check?.blocked ? CHECKLIST_STATE.blocked : m.check?.done ? CHECKLIST_STATE.signed : CHECKLIST_STATE.not_done;
          return (
            <li
              key={m.id}
              className={cn(
                "flex min-w-0 flex-col gap-2.5 rounded-lg border border-border bg-canvas p-3 transition-[box-shadow,background-color] duration-150 hover:shadow-lift sm:gap-3 sm:p-4",
                !out && m.check?.done && !m.check.blocked && "border-chip-green-bd",
                TILE_WASH[key],
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-heading text-xl font-bold tracking-tight sm:text-2xl">{m.name}</div>
                  <div className="truncate text-xs text-muted sm:text-sm">{m.model ?? "—"}</div>
                </div>
                <CheckBadge m={m} />
              </div>

              <div className="flex min-w-0 flex-col items-start gap-1">
                <StatusChip spec={checkSpec} size="sm" label={m.check?.blocked ? "Problem — waiting for a supervisor" : undefined} className="max-w-full" />
                <span className="min-h-4 truncate text-xs text-muted">
                  {m.check?.done && !m.check.blocked ? `Checked by ${m.check.checkedBy ?? "—"}` : !m.check ? "Checklist not done today" : ""}
                </span>
              </div>

              <label className="sr-only" htmlFor={`status-${m.id}`}>{m.name} status</label>
              <div className="relative">
                <span className={cn("pointer-events-none absolute left-3 top-1/2 size-2 -translate-y-1/2 rounded-full sm:left-3.5", toneClasses(spec.tone).dot)} aria-hidden />
                <select
                  id={`status-${m.id}`}
                  value={m.status === "down" ? "maintenance" : m.status}
                  onChange={(e) => choose(m, e.target.value as (typeof FLOOR_STATUSES)[number])}
                  className={cn("h-11 w-full min-w-0 appearance-none truncate rounded-full border pl-7 pr-7 text-xs font-medium focus-visible:outline-2 focus-visible:outline-focus sm:pl-8 sm:pr-9 sm:text-sm", toneClasses(spec.tone).chip)}
                >
                  {FLOOR_STATUSES.map((s) => (
                    <option key={s} value={s} disabled={s === "active" && out && !isSupervisor}>
                      {MACHINE_STATUS_LABEL[s]}{s === "active" && out && !isSupervisor ? " (supervisor)" : ""}
                    </option>
                  ))}
                </select>
                <svg className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
              </div>
              {out && m.statusNote ? (
                <p className="text-xs text-text">
                  {m.statusNote}
                  {m.statusChangedBy ? <span className="text-muted"> · {m.statusChangedBy}{m.statusChangedAt ? `, ${time.format(new Date(m.statusChangedAt))}` : ""}</span> : null}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
      <CalcFooter
        className="mt-3 border-t border-border"
        items={[
          { label: "Checked", value: `${counts.checked}/${machines.filter((m) => m.status === "active").length}` },
          { label: "Available", value: `${machines.filter((m) => m.status === "active").length}/${machines.length}` },
          { label: "Open problems", value: counts.blocked },
        ]}
      />

      <Dialog open={pendingChange !== null} onOpenChange={(o) => !o && setPendingChange(null)}>
        {pendingChange ? (
          <DialogContent
            title={`${pendingChange.machine.name}: ${MACHINE_STATUS_LABEL[pendingChange.status]}`}
            description={
              pendingChange.status === "active"
                ? "Put this lathe back in service. It can run once today's checklist is signed."
                : "No pieces can be logged on it until a supervisor sets it back to Available."
            }
          >
            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                confirm();
              }}
            >
              {error ? <FormAlert>{error}</FormAlert> : null}
              <Field label={pendingChange.status === "active" ? "Note (optional)" : "What happened?"} htmlFor="status-note" required={pendingChange.status !== "active"}>
                <Textarea
                  id="status-note"
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={pendingChange.status === "crashed" ? "Turret hit the chuck on OP2, X axis alarm" : pendingChange.status === "maintenance" ? "Waiting on hydraulic pump" : "Repaired and test cut OK"}
                />
              </Field>
              <Button type="submit" size="lg" className="w-full" variant={pendingChange.status === "crashed" ? "danger" : "primary"} loading={pending} disabled={pendingChange.status !== "active" && note.trim().length < 3}>
                {pendingChange.status === "active" ? "Set to Available" : `Mark as ${MACHINE_STATUS_LABEL[pendingChange.status].toLowerCase()}`}
              </Button>
            </form>
          </DialogContent>
        ) : null}
      </Dialog>
    </div>
  );
}
