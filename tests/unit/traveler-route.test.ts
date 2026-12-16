import { describe, expect, it } from "vitest";
import {
  availableConfirms,
  checkScan,
  currentStep,
  deriveState,
  routeFor,
  TRAVELER_STEPS,
  type Actor,
  type EventKind,
  type TravelerEvent,
  type TravelerInput,
  type TravelerStep,
} from "@/features/traveler/route";

const sup: Actor = { role: "supervisor", departments: [] };
const shipper: Actor = { role: "operator", departments: ["shipping"] };
const sawOp: Actor = { role: "operator", departments: ["saw", "turning", "milling"] };
const turner: Actor = { role: "operator", departments: ["turning"] };
const miller: Actor = { role: "operator", departments: ["milling"] };

let seq = 0;
const ev = (step: TravelerStep, kind: EventKind = "confirm", quantity: number | null = null): TravelerEvent => ({ seq: ++seq, step, kind, quantity });
const wo = (events: TravelerEvent[], o: Partial<TravelerInput> = {}): TravelerInput => ({
  ordered: 100,
  sawTotal: 0,
  requiresSaw: true,
  requiresMilling: false,
  events,
  ...o,
});
const stateOf = (i: TravelerInput, step: TravelerStep) => deriveState(i).find((s) => s.step === step)!;
const ok = (i: TravelerInput, a: Actor, step: TravelerStep, quantity: number | null = null, kind: EventKind = "confirm", reason?: string) =>
  checkScan(i, a, { step, kind, quantity, reason });

describe("route", () => {
  it("standard route skips milling", () => {
    expect(routeFor({ requiresSaw: true, requiresMilling: false })).toEqual([
      "material_received",
      "released_to_saw",
      "cut_complete",
      "ready_at_workstation",
      "received_for_shipping",
      "shipped",
    ]);
  });
  it("milling route includes milling before shipping", () => {
    expect(routeFor({ requiresSaw: true, requiresMilling: true })).toEqual(TRAVELER_STEPS);
  });
  it("pre-cut route skips both saw steps", () => {
    expect(routeFor({ requiresSaw: false, requiresMilling: false })).toEqual(["material_received", "ready_at_workstation", "received_for_shipping", "shipped"]);
  });
  it("raw material is binary, pre-cut blanks are counted in pieces", () => {
    expect(stateOf(wo([]), "material_received").counting).toBe("binary");
    expect(stateOf(wo([], { requiresSaw: false }), "material_received").counting).toBe("pieces");
  });
});

describe("happy path (standard route)", () => {
  it("walks every step in order", () => {
    let events: TravelerEvent[] = [];
    let i = wo(events);
    expect(currentStep(deriveState(i))).toBe("material_received");
    expect(availableConfirms(i, shipper)).toEqual(["material_received"]);

    events = [...events, ev("material_received")];
    i = wo(events);
    expect(currentStep(deriveState(i))).toBe("released_to_saw");
    expect(availableConfirms(i, sawOp)).toEqual(["released_to_saw"]);

    events = [...events, ev("released_to_saw")];
    i = wo(events, { sawTotal: 100 });
    expect(ok(i, sawOp, "cut_complete")).toEqual({ ok: true });
    events = [...events, ev("cut_complete")];
    i = wo(events, { sawTotal: 100 });
    expect(currentStep(deriveState(i))).toBe("ready_at_workstation");
    expect(stateOf(i, "ready_at_workstation").cap).toBe(100);

    events = [...events, ev("ready_at_workstation", "confirm", 100)];
    i = wo(events, { sawTotal: 100 });
    events = [...events, ev("received_for_shipping", "confirm", 100), ev("shipped", "confirm", 100)];
    i = wo(events, { sawTotal: 100 });
    expect(currentStep(deriveState(i))).toBe("done");
    expect(availableConfirms(i, sup)).toEqual([]);
  });
});

describe("blocked moves", () => {
  it("saw logs made before the traveler reaches the saw don't open later steps", () => {
    const i = wo([], { sawTotal: 100 });
    expect(stateOf(i, "ready_at_workstation").open).toBe(false);
    expect(availableConfirms(i, sawOp)).toEqual([]);
    const released = wo([ev("material_received"), ev("released_to_saw")], { sawTotal: 40 });
    expect(stateOf(released, "ready_at_workstation")).toMatchObject({ open: true, cap: 40 });
  });
  it("can't skip ahead", () => {
    const i = wo([]);
    expect(ok(i, sawOp, "released_to_saw")).toMatchObject({ ok: false, code: "not_open" });
    expect(ok(i, shipper, "shipped", 5)).toMatchObject({ ok: false, code: "not_open" });
  });
  it("can't confirm a done step twice", () => {
    const i = wo([ev("material_received")]);
    expect(ok(i, shipper, "material_received")).toMatchObject({ ok: false, code: "already_done" });
  });
  it("milling step is refused when the work order doesn't go to milling", () => {
    expect(ok(wo([]), miller, "received_at_milling", 5)).toMatchObject({ ok: false, code: "not_in_route" });
  });
  it("saw steps are refused on a pre-cut work order", () => {
    expect(ok(wo([], { requiresSaw: false }), sawOp, "released_to_saw")).toMatchObject({ ok: false, code: "not_in_route" });
  });
  it("cutting can't be finished short without a supervisor", () => {
    const i = wo([ev("material_received"), ev("released_to_saw")], { sawTotal: 60 });
    expect(ok(i, sawOp, "cut_complete")).toMatchObject({ ok: false, code: "cut_short" });
    expect(ok(i, sup, "cut_complete", null, "close_step", "Bar ran short")).toEqual({ ok: true });
  });
});

describe("permissions", () => {
  const ready = wo([ev("material_received"), ev("released_to_saw"), ev("cut_complete")], { sawTotal: 100 });
  it("a saw operator can't receive material or ship", () => {
    expect(ok(wo([]), sawOp, "material_received")).toMatchObject({ ok: false, code: "not_allowed" });
    const atShip = wo([...ready.events, ev("ready_at_workstation", "confirm", 100), ev("received_for_shipping", "confirm", 100)], { sawTotal: 100 });
    expect(ok(atShip, sawOp, "shipped", 10)).toMatchObject({ ok: false, code: "not_allowed" });
    expect(ok(atShip, shipper, "shipped", 10)).toEqual({ ok: true });
  });
  it("a turning operator can mark ready at workstation", () => {
    expect(ok(ready, turner, "ready_at_workstation", 10)).toEqual({ ok: true });
  });
  it("supervisors can confirm any step", () => {
    expect(ok(wo([]), sup, "material_received")).toEqual({ ok: true });
  });
  it("only supervisors can override, close or reverse, and they need a reason", () => {
    const i = wo([ev("material_received")]);
    for (const kind of ["override", "close_step", "reverse"] as const) {
      expect(ok(i, shipper, "material_received", null, kind, "because")).toMatchObject({ ok: false, code: "not_allowed" });
    }
    expect(ok(i, sup, "material_received", null, "reverse", "")).toMatchObject({ ok: false, code: "reason" });
    expect(ok(i, sup, "material_received", null, "reverse", "Wrong job")).toEqual({ ok: true });
  });
});

describe("partial quantities", () => {
  const base = [ev("material_received"), ev("released_to_saw"), ev("cut_complete")];
  it("a step can't pass the step before it", () => {
    const i = wo([...base, ev("ready_at_workstation", "confirm", 40)], { sawTotal: 100 });
    expect(stateOf(i, "received_for_shipping")).toMatchObject({ open: true, cap: 40, done: false });
    expect(ok(i, shipper, "received_for_shipping", 40)).toEqual({ ok: true });
    expect(ok(i, shipper, "received_for_shipping", 41)).toMatchObject({ ok: false, code: "quantity" });
  });
  it("40 of 100 can ship while the rest is still being machined", () => {
    const i = wo([...base, ev("ready_at_workstation", "confirm", 40), ev("received_for_shipping", "confirm", 40), ev("shipped", "confirm", 40)], { sawTotal: 100 });
    const s = deriveState(i);
    expect(currentStep(s)).toBe("ready_at_workstation");
    expect(stateOf(i, "shipped")).toMatchObject({ total: 40, done: false });
    expect(ok(i, turner, "ready_at_workstation", 60)).toEqual({ ok: true });
    expect(ok(i, turner, "ready_at_workstation", 61)).toMatchObject({ ok: false, code: "quantity" });
  });
  it("pieces must be a whole number ≥ 1", () => {
    const i = wo(base, { sawTotal: 100 });
    expect(ok(i, turner, "ready_at_workstation", null)).toMatchObject({ code: "quantity" });
    expect(ok(i, turner, "ready_at_workstation", 0)).toMatchObject({ code: "quantity" });
    expect(ok(i, turner, "ready_at_workstation", 2.5)).toMatchObject({ code: "quantity" });
  });
  it("a step with nothing before it reached shows no pieces available", () => {
    const i = wo([...base, ev("ready_at_workstation", "confirm", 10), ev("received_for_shipping", "confirm", 10)], { sawTotal: 100 });
    expect(ok(i, shipper, "received_for_shipping", 1)).toMatchObject({ ok: false, code: "quantity" });
  });
  it("pre-cut blanks cap the next step", () => {
    const i = wo([ev("material_received", "confirm", 30)], { requiresSaw: false });
    expect(stateOf(i, "ready_at_workstation")).toMatchObject({ open: true, cap: 30 });
    expect(ok(i, turner, "ready_at_workstation", 31)).toMatchObject({ code: "quantity" });
    expect(ok(i, shipper, "material_received", 70)).toEqual({ ok: true });
    // Receiving has no limit: extra blanks (spares) may arrive.
    expect(ok(i, shipper, "material_received", 80)).toEqual({ ok: true });
  });
});

describe("supervisor exceptions", () => {
  it("close short marks a piece step done below the order quantity", () => {
    const i = wo([ev("material_received", "confirm", 90), ev("material_received", "close_step")], { requiresSaw: false });
    expect(stateOf(i, "material_received")).toMatchObject({ done: true, closedShort: true, total: 90 });
    expect(currentStep(deriveState(i))).toBe("ready_at_workstation");
  });
  it("after a step is closed short, the next steps only need that many pieces", () => {
    const i = wo(
      [ev("material_received", "confirm", 6), ev("material_received", "close_step"), ev("ready_at_workstation", "confirm", 6), ev("received_for_shipping", "confirm", 6)],
      { requiresSaw: false },
    );
    expect(stateOf(i, "ready_at_workstation")).toMatchObject({ target: 6, done: true, closedShort: false });
    expect(stateOf(i, "received_for_shipping")).toMatchObject({ target: 6, done: true });
    expect(stateOf(i, "shipped")).toMatchObject({ target: 6, done: false });
    expect(ok(i, shipper, "shipped", 6)).toEqual({ ok: true });
  });
  it("extra blanks received don't raise the target above the order", () => {
    const i = wo([ev("material_received", "confirm", 12), ev("ready_at_workstation", "confirm", 10)], { requiresSaw: false, ordered: 10 });
    expect(stateOf(i, "ready_at_workstation")).toMatchObject({ target: 10, done: true });
  });
  it("reverse undoes a binary step and re-confirming is allowed", () => {
    let events = [ev("material_received"), ev("material_received", "reverse")];
    expect(stateOf(wo(events), "material_received").done).toBe(false);
    expect(ok(wo(events), shipper, "material_received")).toEqual({ ok: true });
    events = [...events, ev("material_received")];
    expect(stateOf(wo(events), "material_received").done).toBe(true);
  });
  it("reverse takes pieces back and re-opens a close", () => {
    const i = wo([ev("material_received", "confirm", 90), ev("material_received", "close_step"), ev("material_received", "reverse", 10)], { requiresSaw: false });
    expect(stateOf(i, "material_received")).toMatchObject({ total: 80, done: false, closedShort: false });
  });
  it("reverse can't take back more than was confirmed", () => {
    const i = wo([ev("material_received", "confirm", 20)], { requiresSaw: false });
    expect(ok(i, sup, "material_received", 21, "reverse", "Miscount")).toMatchObject({ code: "quantity" });
    expect(ok(wo([]), sup, "material_received", null, "reverse", "Oops")).toMatchObject({ code: "not_open" });
  });
  it("override skips order and caps", () => {
    const i = wo([]);
    expect(ok(i, sup, "ready_at_workstation", 100, "override", "Material already on the machine")).toEqual({ ok: true });
    const after = wo([ev("ready_at_workstation", "override", 100)]);
    expect(stateOf(after, "ready_at_workstation")).toMatchObject({ total: 100, done: true });
  });
  it("a step can't be closed once done", () => {
    expect(ok(wo([ev("material_received")]), sup, "material_received", null, "close_step", "x y z")).toMatchObject({ code: "already_done" });
  });
});
