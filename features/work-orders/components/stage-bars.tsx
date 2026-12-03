import { ProgressBar } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import type { Stage } from "../progress";

/** One counter per stage: Saw, OP1, OP2… */
export function StageBars({ stages, required, label, className }: { stages: Stage[]; required: number; label: string; className?: string }) {
  return (
    <div className={cn("grid gap-3", stages.length > 2 ? "grid-cols-3" : "grid-cols-2", className)}>
      {stages.map((s) => (
        <div key={s.label}>
          <div className="mb-1 flex justify-between text-xs text-muted">
            <span className="font-medium">{s.label}</span>
            <span className="tabular">{s.done}/{required}</span>
          </div>
          <ProgressBar value={s.done} max={required} label={`${label} ${s.label}`} />
        </div>
      ))}
    </div>
  );
}
