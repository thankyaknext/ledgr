import { describe, expect, it } from "vitest";
import { formatLength, parseLength } from "@/lib/units";

describe("parseLength", () => {
  it.each([
    ["1.375", 1.375],
    ["1,375", 1.375],
    [".5", 0.5],
    ["3/4", 0.75],
    ["1-3/8", 1.375],
    ["1 3/8", 1.375],
    ['2.5"', 2.5],
    ["6in", 6],
  ])("parses %s", (raw, expected) => {
    expect(parseLength(raw)).toBeCloseTo(expected, 6);
  });
  it.each(["", "abc", "1/0", "1--3/8", "1.2.3"])("rejects %s", (raw) => {
    expect(parseLength(raw)).toBeNull();
  });
});

describe("formatLength", () => {
  it("trims trailing zeros and labels units", () => {
    expect(formatLength(1.375)).toBe("1.375 in");
    expect(formatLength("6.2500")).toBe("6.25 in");
    expect(formatLength(null)).toBe("—");
  });
});
