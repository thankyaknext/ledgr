import "server-only";
import type { SessionContext } from "@/lib/auth/session";

export interface Stage {
  label: string;
  done: number;
}

export interface PartStages {
  partId: string;
  workOrderId: string;
  required: number;
  stages: Stage[];
  /** Pieces through the final stage (the last operation, or machined/cut when none). */
  finished: number;
}

/**
 * Counters per part: Saw (cut), then each operation in order (OP1, OP2…).
 * Parts without operations fall back to a single "Machined" counter.
 */
export async function partStages(ctx: SessionContext, filter: { partIds?: string[]; workOrderIds?: string[] }): Promise<Map<string, PartStages>> {
  let pq = ctx.supabase.from("part_progress").select("*").eq("organization_id", ctx.org.id);
  let oq = ctx.supabase.from("part_operation_progress").select("part_id, operation, seq, pieces").eq("organization_id", ctx.org.id);
  if (filter.partIds) {
    if (filter.partIds.length === 0) return new Map();
    pq = pq.in("part_id", filter.partIds);
    oq = oq.in("part_id", filter.partIds);
  }
  if (filter.workOrderIds) {
    if (filter.workOrderIds.length === 0) return new Map();
    pq = pq.in("work_order_id", filter.workOrderIds);
    oq = oq.in("work_order_id", filter.workOrderIds);
  }
  const [{ data: prog }, { data: ops }] = await Promise.all([pq, oq.order("seq")]);
  const opsBy = new Map<string, Stage[]>();
  for (const o of ops ?? []) {
    const list = opsBy.get(o.part_id!) ?? [];
    list.push({ label: o.operation ?? "", done: o.pieces ?? 0 });
    opsBy.set(o.part_id!, list);
  }
  const out = new Map<string, PartStages>();
  for (const p of prog ?? []) {
    const opStages = opsBy.get(p.part_id!) ?? [];
    const stages: Stage[] = [{ label: "Saw", done: p.pieces_cut ?? 0 }, ...(opStages.length ? opStages : [{ label: "Machined", done: p.pieces_machined ?? 0 }])];
    out.set(p.part_id!, {
      partId: p.part_id!,
      workOrderId: p.work_order_id!,
      required: p.quantity_required ?? 0,
      stages,
      finished: stages[stages.length - 1]!.done,
    });
  }
  return out;
}

/** Work-order level: sum of required and finished pieces across its parts. */
export function rollUp(stages: Map<string, PartStages>): Map<string, { req: number; done: number }> {
  const out = new Map<string, { req: number; done: number }>();
  for (const s of stages.values()) {
    const cur = out.get(s.workOrderId) ?? { req: 0, done: 0 };
    cur.req += s.required;
    cur.done += Math.min(s.required, s.finished);
    out.set(s.workOrderId, cur);
  }
  return out;
}
