import { StatusChip } from "@/components/workspace/chip";
import { TIME_STATUS } from "@/lib/chips";
import type { Database } from "@/lib/database.types";

type Status = Database["public"]["Enums"]["time_entry_status"];

export function TimeStatusBadge({ status }: { status: Status }) {
  return <StatusChip spec={TIME_STATUS[status]} />;
}
