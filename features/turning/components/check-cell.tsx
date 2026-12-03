import { AlertTriangle, ArrowUpCircle, Check } from "lucide-react";
import type { CheckStatus } from "../checklist";

export function CheckCell({ status }: { status: CheckStatus | undefined }) {
  if (!status) return <span className="text-subtle">–</span>;
  if (status === "ok") return <span className="inline-flex items-center gap-1 text-success"><Check className="size-4" aria-hidden /><span className="sr-only">OK</span></span>;
  if (status === "fixed") return <span className="inline-flex items-center gap-1 text-warning"><ArrowUpCircle className="size-4" aria-hidden /><span className="text-xs">Fixed</span></span>;
  return <span className="inline-flex items-center gap-1 font-medium text-danger"><AlertTriangle className="size-4" aria-hidden /><span className="text-xs">Problem</span></span>;
}
