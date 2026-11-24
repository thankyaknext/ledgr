import { Badge } from "@/components/ui/badge";
import type { Database } from "@/lib/database.types";

type Status = Database["public"]["Enums"]["time_entry_status"];
const MAP: Record<Status, { label: string; tone: "neutral" | "success" | "warning" | "accent" }> = {
  open: { label: "Clocked in", tone: "success" },
  closed: { label: "Closed", tone: "neutral" },
  needs_review: { label: "Needs review", tone: "warning" },
  corrected: { label: "Corrected", tone: "accent" },
};

export function TimeStatusBadge({ status }: { status: Status }) {
  const m = MAP[status];
  return <Badge tone={m.tone}>{m.label}</Badge>;
}
