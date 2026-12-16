import type { ChipSpec } from "@/lib/chips";
import type { EventKind, StepState } from "./route";

/** Chip for one step on the traveler. */
export function stepChip(s: StepState): ChipSpec {
  if (s.done && s.closedShort) return { tone: "yellow", label: "Closed short" };
  if (s.done) return { tone: "green", label: "Done" };
  if (s.open && s.total > 0) return { tone: "blue", label: "In progress" };
  if (s.open) return { tone: "teal", label: "Ready" };
  return { tone: "gray", label: "Waiting" };
}

export const KIND_LABEL: Record<EventKind, string> = {
  confirm: "Confirmed",
  close_step: "Closed short",
  override: "Override",
  reverse: "Undone",
};

/** Anything other than a normal confirm is an exception a supervisor made. */
export const isException = (k: EventKind) => k !== "confirm";
