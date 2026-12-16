/**
 * Traveler route: the fixed path a work order follows through the shop, and
 * the rules for which scan is allowed next. Pure (no I/O), shared by the UI and
 * the server. The database enforces the same rules in `app.traveler_state` /
 * `public.traveler_scan`; tests/db/traveler.test.ts checks the two agree.
 */

export const TRAVELER_STEPS = [
  "material_received",
  "released_to_saw",
  "cut_complete",
  "ready_at_workstation",
  "received_at_milling",
  "received_for_shipping",
  "shipped",
] as const;
export type TravelerStep = (typeof TRAVELER_STEPS)[number];

export const EVENT_KINDS = ["confirm", "close_step", "override", "reverse"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export type AppRole = "operator" | "supervisor" | "admin" | "owner";

/**
 * How a step counts:
 * - "binary": done once confirmed (no piece count).
 * - "pieces": confirmed in batches of pieces; done when the order quantity is reached or a supervisor closes it.
 * - "cut": the piece count comes from Saw logs; done when the saw operator confirms cutting is finished.
 */
export type StepCounting = "binary" | "pieces" | "cut";

export interface StepMeta {
  key: TravelerStep;
  label: string;
  /** Departments whose members may confirm this step (supervisors and up may confirm any step). */
  departments: string[];
  /** Plain-language "who does this", shown when someone else scans. */
  who: string;
}

export const STEP_META: Record<TravelerStep, StepMeta> = {
  material_received: { key: "material_received", label: "Material received", departments: ["shipping"], who: "Shipping & receiving" },
  released_to_saw: { key: "released_to_saw", label: "Released to saw", departments: ["saw"], who: "the Saw" },
  cut_complete: { key: "cut_complete", label: "Cutting finished", departments: ["saw"], who: "the Saw" },
  ready_at_workstation: { key: "ready_at_workstation", label: "Ready at workstation", departments: ["saw", "turning", "milling"], who: "Saw, Turning or Milling" },
  received_at_milling: { key: "received_at_milling", label: "Received at milling", departments: ["milling"], who: "Milling" },
  received_for_shipping: { key: "received_for_shipping", label: "Received for shipping", departments: ["shipping"], who: "Shipping & receiving" },
  shipped: { key: "shipped", label: "Shipped", departments: ["shipping"], who: "Shipping & receiving" },
};

export interface RouteOptions {
  /** false = material arrives pre-cut: the two saw steps are skipped and hidden. */
  requiresSaw: boolean;
  /** false = no milling: "Received at milling" is skipped and hidden. */
  requiresMilling: boolean;
}

/** The steps this work order goes through, in order. */
export function routeFor(o: RouteOptions): TravelerStep[] {
  return TRAVELER_STEPS.filter((s) => {
    if (!o.requiresSaw && (s === "released_to_saw" || s === "cut_complete")) return false;
    if (!o.requiresMilling && s === "received_at_milling") return false;
    return true;
  });
}

export function countingFor(step: TravelerStep, o: RouteOptions): StepCounting {
  if (step === "cut_complete") return "cut";
  if (step === "released_to_saw") return "binary";
  // Raw material is not counted in pieces; pre-cut blanks are.
  if (step === "material_received") return o.requiresSaw ? "binary" : "pieces";
  return "pieces";
}

export interface TravelerEvent {
  /** Database order (identity column). Later events have a larger seq. */
  seq: number;
  step: TravelerStep;
  kind: EventKind;
  quantity: number | null;
}

export interface StepState {
  step: TravelerStep;
  counting: StepCounting;
  /** Pieces through this step (cut: from Saw logs). 0 for binary steps. */
  total: number;
  /**
   * Pieces this step needs to be done: the order quantity, or fewer when the
   * step before finished short (closed short by a supervisor).
   */
  target: number;
  /** Most pieces this step may reach without an override (null = no limit). */
  cap: number | null;
  /** The previous step has started (or this is the first step). */
  open: boolean;
  done: boolean;
  /** Supervisor closed it short of the order quantity. */
  closedShort: boolean;
}

export interface TravelerInput extends RouteOptions {
  ordered: number;
  /** Pieces logged on the Saw for this work order (not deleted). */
  sawTotal: number;
  events: TravelerEvent[];
}

const adds = (k: EventKind) => k === "confirm" || k === "override";

/** Work out every step's state from the event log. Same algorithm as app.traveler_state in SQL. */
export function deriveState(input: TravelerInput): StepState[] {
  const route = routeFor(input);
  const out: StepState[] = [];
  route.forEach((step, i) => {
    const counting = countingFor(step, input);
    const ev = input.events.filter((e) => e.step === step).sort((a, b) => a.seq - b.seq);
    const lastReverse = Math.max(0, ...ev.filter((e) => e.kind === "reverse").map((e) => e.seq));
    const lastClose = Math.max(0, ...ev.filter((e) => e.kind === "close_step").map((e) => e.seq));
    const anyAfterReverse = ev.some((e) => (adds(e.kind) || e.kind === "close_step") && e.seq > lastReverse);

    let total = 0;
    if (counting === "pieces") {
      total = ev.reduce((s, e) => s + (adds(e.kind) ? (e.quantity ?? 0) : e.kind === "reverse" ? -(e.quantity ?? 0) : 0), 0);
    } else if (counting === "cut") {
      total = input.sawTotal;
    }
    total = Math.max(0, total);

    const closedNow = lastClose > 0 && lastClose > lastReverse;
    const prev = out[i - 1];
    // A step before that finished short lowers what this step needs.
    const target = prev && prev.done && prev.counting !== "binary" ? Math.min(input.ordered, prev.total) : input.ordered;
    let done: boolean;
    if (counting === "pieces") done = total >= target || closedNow;
    else done = anyAfterReverse;

    // Saw logs can exist before the traveler reaches the saw, so cut pieces only
    // count once the cutting step itself is open.
    const open = !prev
      ? true
      : prev.counting === "binary"
        ? prev.done
        : prev.counting === "cut"
          ? prev.done || (prev.open && prev.total > 0)
          : prev.total > 0 || prev.done;
    const cap = counting !== "pieces" ? null : !prev ? null : prev.counting === "binary" ? input.ordered : prev.total;

    out.push({ step, counting, total, target, cap, open, done, closedShort: counting === "pieces" && closedNow && total < target });
  });
  return out;
}

/** The step a work order is "at": the first one not done, or "done" when everything is. */
export function currentStep(state: StepState[]): TravelerStep | "done" {
  return state.find((s) => !s.done)?.step ?? "done";
}

export interface ScanRequest {
  step: TravelerStep;
  kind: EventKind;
  quantity: number | null;
  reason?: string | null;
}

export interface Actor {
  role: AppRole;
  departments: string[];
}

export type ScanCheck = { ok: true } | { ok: false; code: "not_in_route" | "not_allowed" | "not_open" | "already_done" | "quantity" | "reason" | "cut_short"; message: string };

const RANK: Record<AppRole, number> = { operator: 1, supervisor: 2, admin: 3, owner: 4 };
export const isSupervisor = (r: AppRole) => RANK[r] >= RANK.supervisor;

export function canConfirm(actor: Actor, step: TravelerStep): boolean {
  if (isSupervisor(actor.role)) return true;
  return STEP_META[step].departments.some((d) => actor.departments.includes(d));
}

/**
 * Is this scan allowed right now? The database runs the same checks and has the
 * final say; this exists so the UI only offers valid actions.
 */
export function checkScan(input: TravelerInput, actor: Actor, req: ScanRequest): ScanCheck {
  const state = deriveState(input);
  const s = state.find((x) => x.step === req.step);
  if (!s) {
    return {
      ok: false,
      code: "not_in_route",
      message: req.step === "received_at_milling" ? "This work order doesn't go to milling." : "This work order skips that step (the material came pre-cut).",
    };
  }
  const qty = req.quantity;
  const reason = (req.reason ?? "").trim();

  if (req.kind !== "confirm") {
    if (!isSupervisor(actor.role)) return { ok: false, code: "not_allowed", message: "Only a supervisor can do that." };
    if (reason.length < 3) return { ok: false, code: "reason", message: "Write the reason." };
  } else if (!canConfirm(actor, req.step)) {
    return { ok: false, code: "not_allowed", message: `This step is confirmed by ${STEP_META[req.step].who}.` };
  }

  if (req.kind === "close_step") {
    if (s.done) return { ok: false, code: "already_done", message: "This step is already done." };
    return { ok: true };
  }
  if (req.kind === "reverse") {
    if (!s.done && s.total === 0) return { ok: false, code: "not_open", message: "Nothing to reverse on this step yet." };
    if (s.counting === "pieces" && qty !== null && (qty < 1 || qty > s.total)) return { ok: false, code: "quantity", message: `Reverse between 1 and ${s.total} pieces.` };
    return { ok: true };
  }

  // confirm / override need a valid quantity for piece steps and none otherwise.
  if (s.counting === "pieces") {
    if (qty === null || !Number.isInteger(qty) || qty < 1) return { ok: false, code: "quantity", message: "Enter how many pieces." };
  }
  if (req.kind === "override") return { ok: true };

  if (!s.open) {
    const prev = state[state.indexOf(s) - 1]!;
    return { ok: false, code: "not_open", message: `Waiting for "${STEP_META[prev.step].label}" first.` };
  }
  if (s.done) return { ok: false, code: "already_done", message: "This step is already done." };
  if (s.counting === "pieces" && s.cap !== null && s.total + qty! > s.cap) {
    const left = Math.max(0, s.cap - s.total);
    return { ok: false, code: "quantity", message: left === 0 ? "No pieces are available for this step yet." : `Only ${left} more piece${left === 1 ? "" : "s"} can be confirmed here.` };
  }
  if (s.counting === "cut" && s.total < s.target) {
    return { ok: false, code: "cut_short", message: `Only ${s.total} of ${input.ordered} cut. Log the rest on the Saw, or ask a supervisor to close it short.` };
  }
  return { ok: true };
}

/** The steps this person could confirm right now (normally one). */
export function availableConfirms(input: TravelerInput, actor: Actor): TravelerStep[] {
  return deriveState(input)
    .filter((s) => s.open && !s.done && canConfirm(actor, s.step))
    .filter((s) => checkScan(input, actor, { step: s.step, kind: "confirm", quantity: s.counting === "pieces" ? 1 : null }).ok)
    .map((s) => s.step);
}
