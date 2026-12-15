import { ProgressBar } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import type { Stage } from "../progress";
import { stageTone } from "../stage";
import { toneClasses } from "@/components/workspace/chip";

/** One counter per stage: Saw, OP1, OP2… */
export function StageBars({ stages, required, label, className }: { stages: Stage[]; required: number; label: string; className?: string }) {
  return (
    <div className={cn("grid gap-3", stages.length > 2 ? "grid-cols-3" : "grid-cols-2", className)}>
      {stages.map((s) => (
        <div key={s.label}>
          <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted">
            <span className="inline-flex items-center gap-1.5 font-medium text-text"><span aria-hidden className={cn("size-1.5 rounded-full", toneClasses(stageTone(s.label)).dot)} />{s.label}</span>
            <span className="tabular">{s.done}/{required}</span>
          </div>
          <ProgressBar value={s.done} max={required} label={`${label} ${s.label}`} />
        </div>
      ))}
    </div>
  );
}
