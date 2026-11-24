import { describe, expect, it } from "vitest";
import { evaluateFence, friendlyDistance, haversineMeters, insideFence, nearestSite, offsetMeters } from "@/lib/geo/fence";

const SHOP = { id: "s1", name: "Main Shop", lat: 53.33652, lng: -113.53088, radius_m: 120, max_accuracy_m: null };

describe("haversineMeters", () => {
  it("is zero for identical points", () => {
    expect(haversineMeters(53.5, -113.5, 53.5, -113.5)).toBe(0);
  });
  it("matches a known distance (Edmonton to Calgary city centres ~ 248 km)", () => {
    const d = haversineMeters(53.5461, -113.4938, 51.0447, -114.0719);
    expect(d / 1000).toBeGreaterThan(275);
    expect(d / 1000).toBeLessThan(285);
  });
  it("is symmetric", () => {
    const a = haversineMeters(10, 20, -30, 40);
    const b = haversineMeters(-30, 40, 10, 20);
    expect(a).toBeCloseTo(b, 6);
  });
  it("agrees with a 100 m offset within 0.5 m", () => {
    const p = offsetMeters(SHOP.lat, SHOP.lng, 60, 80);
    expect(haversineMeters(SHOP.lat, SHOP.lng, p.lat, p.lng)).toBeCloseTo(100, 0);
  });
  it("handles the antimeridian", () => {
    expect(haversineMeters(0, 179.9995, 0, -179.9995)).toBeLessThan(120);
  });
});

describe("insideFence", () => {
  it("strict mode requires the whole accuracy circle inside", () => {
    expect(insideFence(100, 20, 120, "strict")).toBe(true);
    expect(insideFence(100, 21, 120, "strict")).toBe(false);
  });
  it("lenient mode only requires the point inside", () => {
    expect(insideFence(119, 80, 120, "lenient")).toBe(true);
    expect(insideFence(121, 1, 120, "lenient")).toBe(false);
  });
  it("is inclusive at the boundary", () => {
    expect(insideFence(120, 0, 120, "strict")).toBe(true);
    expect(insideFence(120, 0, 120, "lenient")).toBe(true);
  });
});

describe("evaluateFence", () => {
  const opts = { mode: "strict" as const, defaultMaxAccuracyM: 100 };

  it("accepts a precise reading inside the fence", () => {
    const p = offsetMeters(SHOP.lat, SHOP.lng, 30, 0);
    const r = evaluateFence({ ...p, accuracy: 10 }, [SHOP], opts);
    expect(r.ok).toBe(true);
  });

  it("rejects with a specific distance message when outside", () => {
    const p = offsetMeters(SHOP.lat, SHOP.lng, 460, 0);
    const r = evaluateFence({ ...p, accuracy: 10 }, [SHOP], opts);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe("outside");
      expect(r.message).toBe("You are about 340 m from Main Shop. Move closer and try again.");
    }
  });

  it("rejects poor accuracy before distance", () => {
    const r = evaluateFence({ lat: SHOP.lat, lng: SHOP.lng, accuracy: 150 }, [SHOP], opts);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("poor_accuracy");
  });

  it("uses the site's own accuracy threshold when set", () => {
    const strictSite = { ...SHOP, max_accuracy_m: 20 };
    const r = evaluateFence({ lat: SHOP.lat, lng: SHOP.lng, accuracy: 25 }, [strictSite], opts);
    expect(r.ok).toBe(false);
  });

  it("strict mode rejects an inside point whose accuracy circle crosses the edge", () => {
    const p = offsetMeters(SHOP.lat, SHOP.lng, 100, 0);
    const strict = evaluateFence({ ...p, accuracy: 40 }, [SHOP], opts);
    const lenient = evaluateFence({ ...p, accuracy: 40 }, [SHOP], { ...opts, mode: "lenient" });
    expect(strict.ok).toBe(false);
    if (!strict.ok) expect(strict.message).toMatch(/near the edge of Main Shop/);
    expect(lenient.ok).toBe(true);
  });

  it("picks the nearest of several sites", () => {
    const office = { id: "s2", name: "Office", lat: 53.33891, lng: -113.52702, radius_m: 60, max_accuracy_m: null };
    const p = offsetMeters(office.lat, office.lng, 10, 10);
    const near = nearestSite(p.lat, p.lng, [SHOP, office]);
    expect(near?.site.name).toBe("Office");
    expect(evaluateFence({ ...p, accuracy: 8 }, [SHOP, office], opts).ok).toBe(true);
  });

  it("reports no sites", () => {
    const r = evaluateFence({ lat: 0, lng: 0, accuracy: 5 }, [], opts);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("no_sites");
  });
});

describe("friendlyDistance", () => {
  it("rounds to 10 m below 1 km and shows km above", () => {
    expect(friendlyDistance(3)).toBe("10 m");
    expect(friendlyDistance(344)).toBe("340 m");
    expect(friendlyDistance(1234)).toBe("1.2 km");
  });
});
