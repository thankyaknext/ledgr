import { StatusChip } from "@/components/workspace/chip";
import { WORK_ORDER_STATUS } from "@/lib/chips";
import { WO_STATUS_LABEL } from "../schema";

export function WorkOrderStatusBadge({ status }: { status: keyof typeof WO_STATUS_LABEL }) {
  return <StatusChip spec={{ ...WORK_ORDER_STATUS[status], label: WO_STATUS_LABEL[status] }} />;
}
