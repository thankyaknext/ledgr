import { AlertTriangle, ArrowUpCircle, Check } from "lucide-react";
import { Chip } from "@/components/workspace/chip";
import type { CheckStatus } from "../checklist";

export function CheckCell({ status }: { status: CheckStatus | undefined }) {
  if (!status) return <span className="text-subtle">–</span>;
  if (status === "ok") return <span className="inline-flex items-center gap-1 text-chip-green-fg"><Check className="size-4" strokeWidth={2.5} aria-hidden /><span className="sr-only">OK</span></span>;
  if (status === "fixed") return <Chip tone="blue" size="sm"><ArrowUpCircle aria-hidden />Fixed</Chip>;
  return <Chip tone="red" size="sm"><AlertTriangle aria-hidden />Problem</Chip>;
}
