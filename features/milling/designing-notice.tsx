import { Boxes } from "lucide-react";
import type { SessionContext } from "@/lib/auth/session";
import { machinesFor } from "@/features/production/queries";
import { Badge } from "@/components/ui/badge";
import { MACHINE_STATUS_LABEL } from "@/lib/machines";

/** Placeholder until Milling trackers are specified. Piece logging already works. */
export async function MillingDesigningNotice({ ctx }: { ctx: SessionContext }) {
  const machines = await machinesFor(ctx, "milling");
  return (
    <div className="mb-6 grid gap-4 rounded-lg border border-dashed border-border-strong p-5 sm:grid-cols-[1fr_auto]">
      <div className="flex gap-3">
        <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-surface text-muted"><Boxes className="size-5" aria-hidden /></div>
        <div>
          <h2 className="font-semibold">This section is being designed</h2>
          <p className="mt-1 text-sm text-muted">
            Milling-specific trackers (fixtures, work offsets, cutters) will be added here. Logging pieces against a work order
            already works below, and counts toward each part&apos;s progress.
          </p>
        </div>
      </div>
      <div>
        <div className="mb-1.5 text-xs font-medium text-muted">Milling machines</div>
        <ul className="flex flex-wrap gap-1.5">
          {machines.length ? machines.map((m) => (
            <li key={m.id}><Badge tone={m.status === "active" ? "outline" : "danger"}>{m.name}{m.status === "active" ? "" : ` · ${MACHINE_STATUS_LABEL[m.status].toLowerCase()}`}</Badge></li>
          )) : <li className="text-sm text-muted">None yet</li>}
        </ul>
      </div>
    </div>
  );
}
