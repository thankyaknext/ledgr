import { Badge } from "@/components/ui/badge";
import { WO_STATUS_LABEL } from "../schema";

const TONE = { open: "accent", in_progress: "success", on_hold: "warning", completed: "neutral", cancelled: "outline" } as const;

export function WorkOrderStatusBadge({ status }: { status: keyof typeof WO_STATUS_LABEL }) {
  return <Badge tone={TONE[status]}>{WO_STATUS_LABEL[status]}</Badge>;
}
