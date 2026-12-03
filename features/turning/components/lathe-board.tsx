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

const STATUS_STYLE: Record<string, { blob: string; dot: string }> = {
  active: { blob: "", dot: "bg-success" },
  crashed: { blob: "bg-danger-soft border-danger/40", dot: "bg-danger" },
  maintenance: { blob: "bg-warning-soft border-warning/40", dot: "bg-warning" },
};

function CheckBadge({ m }: { m: BoardMachine }) {
  const base = "flex size-12 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95 sm:size-14";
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
      <div className="mb-4 flex flex-wrap gap-2 text-sm" aria-label="Summary">
        <span className="rounded-full bg-success-soft px-3 py-1 font-medium text-success">{counts.checked} of {machines.length} checked</span>
        {counts.blocked ? <span className="rounded-full bg-danger-soft px-3 py-1 font-medium text-danger">{counts.blocked} blocked by a problem</span> : null}
        {counts.crashed ? <span className="rounded-full bg-danger-soft px-3 py-1 font-medium text-danger">{counts.crashed} crashed</span> : null}
        {counts.maintenance ? <span className="rounded-full bg-warning-soft px-3 py-1 font-medium text-warning">{counts.maintenance} down for maintenance</span> : null}
      </div>

      <ul className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3 xl:grid-cols-4">
        {machines.map((m) => {
          const style = STATUS_STYLE[m.status === "down" ? "maintenance" : m.status] ?? STATUS_STYLE.active!;
          const out = m.status !== "active";
          return (
            <li
              key={m.id}
              className={cn(
                "flex min-w-0 flex-col gap-2.5 rounded-[24px] border border-border bg-surface p-3 transition-colors sm:gap-3 sm:rounded-[28px] sm:p-4",
                !out && m.check?.done && !m.check.blocked && "border-success/30 bg-success-soft/50",
                style.blob,
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xl font-bold tracking-tight sm:text-2xl">{m.name}</div>
                  <div className="truncate text-xs text-muted sm:text-sm">{m.model ?? "—"}</div>
                </div>
                <CheckBadge m={m} />
              </div>

              <div className="text-xs text-muted">
                {m.check?.blocked
                  ? "Checklist problem: waiting for a supervisor"
                  : m.check?.done
                    ? `Checked by ${m.check.checkedBy ?? "—"}`
                    : "Checklist not done today"}
              </div>

              <label className="sr-only" htmlFor={`status-${m.id}`}>{m.name} status</label>
              <div className="relative">
                <span className={cn("pointer-events-none absolute left-3 top-1/2 size-2.5 -translate-y-1/2 rounded-full sm:left-3.5", style.dot)} aria-hidden />
                <select
                  id={`status-${m.id}`}
                  value={m.status === "down" ? "maintenance" : m.status}
                  onChange={(e) => choose(m, e.target.value as (typeof FLOOR_STATUSES)[number])}
                  className="h-11 w-full min-w-0 appearance-none truncate rounded-full border border-border-strong bg-canvas pl-7 pr-7 text-xs font-medium focus-visible:outline-2 focus-visible:outline-focus sm:pl-8 sm:pr-9 sm:text-sm"
                >
                  {FLOOR_STATUSES.map((s) => (
                    <option key={s} value={s} disabled={s === "active" && out && !isSupervisor}>
                      {MACHINE_STATUS_LABEL[s]}{s === "active" && out && !isSupervisor ? " (supervisor)" : ""}
                    </option>
                  ))}
                </select>
                <svg className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
              </div>
              {out && m.statusNote ? (
                <p className="text-xs text-text/80">
                  {m.statusNote}
                  {m.statusChangedBy ? <span className="text-muted"> · {m.statusChangedBy}{m.statusChangedAt ? `, ${time.format(new Date(m.statusChangedAt))}` : ""}</span> : null}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>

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
