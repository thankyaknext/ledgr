import { Boxes } from "lucide-react";
import type { SessionContext } from "@/lib/auth/session";
import { machinesFor } from "@/features/production/queries";
import { IconTile } from "@/components/workspace/page-header";
import { StatusChip } from "@/components/workspace/chip";
import { GhostAdd } from "@/components/workspace/section";
import { MACHINE_STATUS } from "@/lib/chips";
import { atLeast } from "@/lib/auth/roles";

/** Placeholder until Milling trackers are specified. Piece logging already works. */
export async function MillingDesigningNotice({ ctx }: { ctx: SessionContext }) {
  const machines = await machinesFor(ctx, "milling");
  return (
    <section aria-labelledby="milling-designing" className="mb-8 rounded-lg border border-dashed border-border-strong bg-band/40 p-5">
      <div className="flex gap-4">
        <IconTile icon={Boxes} tone="purple" />
        <div className="min-w-0">
          <h2 id="milling-designing" className="text-lg font-semibold tracking-tight">This section is being designed</h2>
          <p className="mt-1 max-w-prose text-sm text-muted">
            Milling-specific trackers (fixtures, work offsets, cutters) will be added here. Logging pieces against a work order
            already works below, and counts toward each part&apos;s progress.
          </p>
        </div>
      </div>
      <div className="mt-4">
        <div className="smallcaps mb-2 text-2xs text-subtle">Milling machines</div>
        <ul className="flex flex-wrap gap-1.5">
          {machines.length ? machines.map((m) => (
            <li key={m.id}><StatusChip spec={MACHINE_STATUS[m.status]} label={m.status === "active" ? m.name : `${m.name} · ${MACHINE_STATUS[m.status].label.toLowerCase()}`} size="sm" /></li>
          )) : <li className="text-sm text-muted">None yet</li>}
        </ul>
        {machines.length === 0 && atLeast(ctx.role, "admin") ? <div className="mt-3 max-w-xs"><GhostAdd href="/admin/machines" dashed>Add a milling machine</GhostAdd></div> : null}
      </div>
    </section>
  );
}
