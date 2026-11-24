import { describe, expect, it } from "vitest";
import { deviation, evaluate, formatTol, limits } from "@/lib/tolerance";

const rod = { nominal: 1.25, lowerTol: -0.0005, upperTol: 0 }; // 1.2495 – 1.2500
const len = { nominal: 6, lowerTol: -0.005, upperTol: 0.005 }; // 5.995 – 6.005, band 0.010

describe("tolerance", () => {
  it("computes limits without float noise", () => {
    expect(limits(rod)).toEqual({ lower: 1.2495, upper: 1.25, band: 0.0005 });
  });
  it("passes comfortably inside the band", () => {
    expect(evaluate(6.0, len)).toBe("pass");
    expect(evaluate(1.2497, rod)).toBe("pass");
  });
  it("warns within 10% of the band from a limit (inclusive)", () => {
    expect(evaluate(6.004, len)).toBe("warn"); // margin 0.001 = 10% of 0.010
    expect(evaluate(5.9959, len)).toBe("warn");
    expect(evaluate(6.0039, len)).toBe("pass"); // margin 0.0011
    expect(evaluate(1.24995, rod)).toBe("warn");
  });
  it("is in tolerance exactly at the limits (warn), out just past them", () => {
    expect(evaluate(6.005, len)).toBe("warn");
    expect(evaluate(6.0051, len)).toBe("fail");
    expect(evaluate(1.2494, rod)).toBe("fail");
    expect(evaluate(1.25, rod)).toBe("warn");
  });
  it("supports a custom warn fraction", () => {
    expect(evaluate(6.003, len, 0.25)).toBe("warn");
    expect(evaluate(6.003, len, 0)).toBe("pass");
  });
  it("computes signed deviation", () => {
    expect(deviation(1.2497, rod)).toBe(-0.0003);
  });
  it("formats symmetric and asymmetric tolerances", () => {
    expect(formatTol(len, 3)).toBe("±0.005");
    expect(formatTol(rod)).toBe("+0.0000 / −0.0005");
  });
});
