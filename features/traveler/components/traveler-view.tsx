import { StatusChip, Chip } from "@/components/workspace/chip";
import { ProgressBar } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import { STEP_META, type StepState } from "../route";
import { stepChip, KIND_LABEL, isException } from "../labels";
import type { HistoryRow } from "../queries";

/** The route as a numbered list: one row per step with its state and piece count. */
export function StepList({ state, current }: { state: StepState[]; current: string }) {
  return (
    <ol className="divide-y divide-border rounded-[10px] border border-border" aria-label="Route">
      {state.map((s, i) => {
        const chip = stepChip(s);
        const showCount = s.counting !== "binary";
        return (
          <li key={s.step} aria-current={s.step === current ? "step" : undefined} className={cn("px-4 py-3", s.step === current && "bg-band/60")}>
            <div className="flex items-center gap-3">
              <span aria-hidden className={cn("grid size-7 shrink-0 place-items-center rounded-full border text-xs font-semibold tabular", s.done ? "border-success bg-success-soft text-success-strong" : "border-border text-muted")}>
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 font-medium">{STEP_META[s.step].label}</span>
              {showCount ? <span className="tabular text-sm text-muted">{s.total}/{s.target}</span> : null}
              <StatusChip spec={chip} size="sm" />
            </div>
            {showCount && s.total > 0 && !s.done ? (
              <ProgressBar className="mt-2 pl-10" value={s.total} max={s.target} label={`${STEP_META[s.step].label} pieces`} />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

/** Every scan, newest first. Exceptions are marked and show their reason. */
export function History({ rows, tz }: { rows: HistoryRow[]; tz: string }) {
  if (rows.length === 0) return <p className="rounded-[10px] border border-dashed border-border px-4 py-6 text-center text-sm text-muted">No scans yet.</p>;
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: tz, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  return (
    <ul className="divide-y divide-border border-y border-border">
      {[...rows].reverse().map((r) => {
        const details = [
          r.quantity !== null ? `${r.quantity} pcs` : null,
          r.scrapQuantity ? `${r.scrapQuantity} scrap` : null,
          r.materialText,
          r.heatLot ? `Heat/lot ${r.heatLot}` : null,
          r.supplier,
          r.machine,
          r.location,
          r.condition ? `Condition: ${r.condition}` : null,
          r.carrier,
          r.trackingNumber ? `Tracking ${r.trackingNumber}` : null,
          r.shipDate ? `Shipped ${r.shipDate}` : null,
        ].filter(Boolean);
        return (
          <li key={r.id} className="px-1 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-medium">{STEP_META[r.step].label}</span>
              {isException(r.kind) ? (
                <Chip tone="orange" dot size="sm">Exception · {KIND_LABEL[r.kind]}</Chip>
              ) : null}
              <span className="ml-auto text-xs text-muted tabular"><time dateTime={r.occurredAt}>{fmt.format(new Date(r.occurredAt))}</time></span>
            </div>
            <div className="mt-0.5 text-sm text-muted">
              {r.who}
              {r.source === "traveler_qr" ? " · scanned" : ""}
              {details.length ? ` · ${details.join(" · ")}` : ""}
            </div>
            {r.reason ? <p className="mt-1 text-sm"><span className="font-medium">Reason:</span> {r.reason}</p> : null}
            {r.comment ? <p className="mt-1 text-sm">{r.comment}</p> : null}
          </li>
        );
      })}
    </ul>
  );
}
