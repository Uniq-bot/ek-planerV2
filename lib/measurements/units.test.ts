import { mmToUnit, unitToMm } from "./units";

describe("height unit conversion", () => {
  test.each([
    ["mm", 3000, 3000],
    ["cm", 300, 3000],
    ["m", 3, 3000],
  ] as const)("converts %s to the canonical millimetres", (unit, displayValue, expectedMm) => {
    expect(unitToMm(displayValue, unit)).toBe(expectedMm);
    expect(mmToUnit(expectedMm, unit)).toBe(displayValue);
  });

  test("preserves decimal display values to millimetre precision", () => {
    expect(unitToMm(2.75, "m")).toBe(2750);
    expect(unitToMm(275.5, "cm")).toBe(2755);
  });
});
