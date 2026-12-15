import type { ChipTone } from "@/lib/chips";

interface StageLike { label: string; done: number }

/**
 * Board column for a part, derived from its counters (no stored field): the
 * first stage that has not reached the required quantity, or "Done".
 */
export function currentStage(stages: StageLike[], required: number): string {
  if (required <= 0) return stages[0]?.label ?? "Done";
  const open = stages.find((s) => s.done < required);
  return open ? open.label : "Done";
}

/** Column order: Saw, OP1, OP2…, Machined, Done. */
export function stageColumns(labels: Iterable<string>): string[] {
  const set = new Set(labels);
  const ops = [...set].filter((l) => /^OP\d+/i.test(l)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return ["Saw", ...ops, ...(set.has("Machined") ? ["Machined"] : []), "Done"];
}

export function stageTone(label: string): ChipTone {
  if (label === "Saw") return "orange";
  if (label === "Done") return "green";
  if (label === "Machined") return "teal";
  const n = Number(/\d+/.exec(label)?.[0] ?? 1);
  return (["teal", "blue", "purple", "pink"] as const)[(n - 1) % 4]!;
}
