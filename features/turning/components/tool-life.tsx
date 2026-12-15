import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function LifeBadge({ status }: { status: string | null }) {
  if (status === "over") return <Badge tone="danger">Past expected life</Badge>;
  if (status === "near") return <Badge tone="warning">Near end of life</Badge>;
  if (status === "ok") return <Badge tone="success">OK</Badge>;
  return <Badge>No data</Badge>;
}

export function LifeBar({ current, expected }: { current: number; expected: number | null }) {
  if (!expected) return <div className="text-xs text-muted">{current} pcs on this edge · no expected life set</div>;
  const pct = Math.min(100, Math.round((current / expected) * 100));
  const tone = current >= expected ? "bg-chip-red-dot" : current >= expected * 0.8 ? "bg-chip-yellow-dot" : "bg-chip-green-dot";
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs text-muted">
        <span>This edge</span>
        <span className="tabular">{current} / {expected} pcs</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={expected} aria-valuenow={current} aria-label="Insert life used">
        <div className={cn("h-full rounded-full", tone)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
