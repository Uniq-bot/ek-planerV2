import {
  formatLandArea, landAreaFromTotal, landAreaMm2, parsePrintScale, parseReferenceLength, plotAreaTotal, plotReferenceWidthMm,
  referenceDistance, referenceGridSizeMm, referenceWidthMm, splitAana, totalAana,
} from "./referenceScale";
import { formatLength, formatRulerLabel, getRulerStepMm, mmToUnit } from "./units";
import { formatWallDimension } from "./wallDimensions";

describe("plan reference scale", () => {
  test.each([
    ["30 ft", "ft", 9144],
    ["360 IN", "in", 9144],
    ["914.4cm", "cm", 9144],
    ["9.144 m", "m", 9144],
    ["9144 mm", "mm", 9144],
    ["30 feet 6 inches", "ft", 9296.4],
    ["30' 6\"", "ft", 9296.4],
    ["30′-6″", "ft", 9296.4],
    ["  .5 metres ", "m", 500],
  ] as const)("reads %s independently of the selected unit", (text, unit, mm) => {
    const parsed = parseReferenceLength(text, "mm");
    expect(parsed?.unit).toBe(unit);
    expect(parsed?.mm).toBeCloseTo(mm, 6);
  });

  test("uses the selected unit for a number without a suffix", () => {
    expect(parseReferenceLength("12.5", "ft")).toEqual({ unit: "ft", mm: 3810 });
    expect(parseReferenceLength("12.5", "cm")).toEqual({ unit: "cm", mm: 125 });
  });

  test.each(["", "0", "-4 ft", "12m2", "3 yards", "2 ft 4 cm", "4in extra", "1/0 in", "1:100", "Infinity"])(
    "rejects invalid distances such as %s", (text) => {
      expect(parseReferenceLength(text, "m")).toBeNull();
    });

  test("converts print ratios and mixed-unit scale legends to real size", () => {
    expect(parsePrintScale("1 : 100")).toBe(100);
    expect(parsePrintScale("1 in = 20 ft")).toBeCloseTo(240);
    expect(parsePrintScale('1/4" = 1\'')).toBeCloseTo(48);
    expect(parsePrintScale("1 cm = 5 m")).toBe(500);
    for (const invalid of ["0:2", "1:0", ":1", "2 = 3", "1cm = 5", "1in = -1ft"]) {
      expect(parsePrintScale(invalid)).toBeNull();
    }
  });

  test("maps a full width, vertical line or diagonal to the same proportional image", () => {
    const a = { x: 0.1, y: 0.1 };
    expect(referenceWidthMm(10000, 2, null)).toBe(10000);
    expect(referenceWidthMm(4000, 2, [a, { x: 0.1, y: 0.9 }])).toBeCloseTo(10000);
    expect(referenceWidthMm(5000, 2, [a, { x: 0.4, y: 0.9 }])).toBeCloseTo(10000);
    expect(referenceWidthMm(5000, 0.5, [a, { x: 0.1, y: 0.35 }])).toBeCloseTo(10000);
    expect(referenceWidthMm(5000, 2, [a])).toBeNull();
    expect(referenceWidthMm(5000, 2, [a, a])).toBeNull();
  });

  test("converts a measured distance between feet and inches without rounding the scale", () => {
    const pair = [{ x: 0.1, y: 0.1 }, { x: 0.4, y: 0.9 }];
    expect(referenceDistance(1200, 2, [pair[0], pair[0]])).toBeNull();
    expect(referenceDistance(1200, 2, [pair[0]])).toBeNull();
    const width = referenceWidthMm(9296.4, 2, pair)!;
    expect(formatLength(referenceDistance(width, 2, pair)!, "ft")).toBe("30.5 ft");
    expect(formatLength(referenceDistance(width, 2, pair)!, "in")).toBe("366 in");
    expect(referenceDistance(width, 2, pair)).toBeCloseTo(9296.4, 8);
    expect(referenceDistance(width, 2, [{ x: 0, y: 0 }, { x: 0.25, y: 0 }])).toBeCloseTo(4648.2, 8);
  });

  test("grid spacing matches the imperial scale without replacing custom spacing", () => {
    expect(referenceGridSizeMm(500, "m")).toBe(500);
    expect(referenceGridSizeMm(500, "ft")).toBe(304.8);
    expect(mmToUnit(referenceGridSizeMm(500, "in"), "in")).toBeCloseTo(12);
    expect(referenceGridSizeMm(250, "ft")).toBe(250);
  });

  test("ruler ticks, dimensions and wall labels agree in both imperial units", () => {
    expect(getRulerStepMm(0.1, "ft").majorStepMm).toBeCloseTo(1524);
    expect(formatRulerLabel(1524, "ft")).toBe("5ft");
    expect(formatLength(1524, "ft")).toBe("5 ft");
    expect(formatWallDimension(1524, "ft")).toBe("5 ft");
    expect(formatRulerLabel(1524, "in")).toBe("60in");
    expect(formatLength(1524, "in")).toBe("60 in");
    expect(formatWallDimension(1524, "in")).toBe("60 in");
  });
});

describe("land area scale", () => {
  const area = { ropani: 0, aana: 4, paisa: 0, daam: 0 };
  const boundary = [
    { x: 0.375, y: 0.25 }, { x: 0.625, y: 0.25 },
    { x: 0.625, y: 0.75 }, { x: 0.375, y: 0.75 },
  ];

  test("converts fractional and mixed units from the exact 5476 square feet per ropani", () => {
    const ropani = 5476 * 304.8 ** 2;
    expect(landAreaMm2(area)).toBeCloseTo(ropani / 4, 6);
    expect(landAreaMm2({ ropani: 1, aana: 2, paisa: 3, daam: 0.5 }))
      .toBeCloseTo(ropani * (1 + 2 / 16 + 3 / 64 + 0.5 / 256), 6);
    expect(landAreaMm2({ ...area, aana: 16 })).toBeCloseTo(ropani, 6);
    expect(formatLandArea(landAreaMm2(area)!, "ft")).toBe("127.18 m² · 1,369 ft²");
    expect(formatLandArea(landAreaMm2(area)!, "in")).toBe("127.18 m² · 197,136 in²");
  });

  test.each([
    [1369, "ft²"], [127.18426176, "m²"], [4, "aana"],
  ] as const)("scales the same traced plot from %s %s", (value, unit) => {
    const entered = landAreaFromTotal(value, unit);
    expect(plotAreaTotal(entered, "ft²")).toBeCloseTo(1369, 10);
    expect(plotAreaTotal(entered, "m²")).toBeCloseTo(127.18426176, 10);
    expect(splitAana(totalAana(entered))).toEqual(area);
    const width = plotReferenceWidthMm({ area: entered, boundary }, 2)!;
    expect(mmToUnit(width, "ft")).toBeCloseTo(148, 8);
    expect(mmToUnit(referenceDistance(width, 2, boundary)!, "ft")).toBeCloseTo(37, 8);
  });

  test.each(["ft²", "m²"] as const)("accepts fractional %s totals for the whole image and rejects invalid areas", (unit) => {
    const page = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
    const plot = { area: landAreaFromTotal(200.5, unit), boundary: page };
    const width = plotReferenceWidthMm(plot, 2)!;
    expect(mmToUnit(width, unit === "ft²" ? "ft" : "m")).toBeCloseTo(Math.sqrt(401), 10);
    expect(formatLandArea(landAreaMm2(plot.area)!, "in", unit)).toMatch(/m² · .* ft²$/);
    for (const invalid of [0, -1, NaN, Infinity]) {
      expect(plotReferenceWidthMm({ ...plot, area: landAreaFromTotal(invalid, unit) }, 2)).toBeNull();
    }
  });

  test("a total aana entry and its four-part equivalent produce the same scale", () => {
    expect(splitAana(20.5625)).toEqual({ ropani: 1, aana: 4, paisa: 2, daam: 1 });
    for (const aana of [0.125, 4.5, 12.1, 16, 20.5625]) {
      const mixed = splitAana(aana);
      expect(totalAana(mixed)).toBeCloseTo(aana, 12);
      expect(plotReferenceWidthMm({ area: { ...area, aana }, boundary }, 2))
        .toBeCloseTo(plotReferenceWidthMm({ area: mixed, boundary }, 2)!, 8);
    }
  });

  test("a total alone scales the whole image and fills a diagonal in the selected unit", () => {
    const page = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
    const width = plotReferenceWidthMm({ area, boundary: page }, 1)!;
    expect(mmToUnit(width, "ft")).toBeCloseTo(37);
    const diagonal = referenceDistance(width, 1, [page[0], page[2]])!;
    expect(mmToUnit(diagonal, "ft")).toBeCloseTo(37 * Math.SQRT2);
    expect(mmToUnit(diagonal, "in")).toBeCloseTo(444 * Math.SQRT2);
  });

  test("a square of 4 aana is 37 feet on every side regardless of page margins", () => {
    const width = plotReferenceWidthMm({ area, boundary }, 2)!;
    expect(mmToUnit(width, "ft")).toBeCloseTo(148);
    expect(plotReferenceWidthMm({ area, boundary: [...boundary].reverse() }, 2)).toBe(width);
    expect(mmToUnit(referenceDistance(width, 2, boundary)!, "ft")).toBeCloseTo(37);
    expect(mmToUnit(referenceDistance(width, 2, boundary.slice(1))!, "in")).toBeCloseTo(444);
    expect(mmToUnit(referenceDistance(width, 2, [boundary[0], boundary[2]])!, "ft")).toBeCloseTo(37 * Math.SQRT2);
  });

  test("uses the actual polygon area on a portrait plan with a concave plot", () => {
    const outline = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0.5, y: 0.5 }, { x: 0, y: 1 }];
    const width = plotReferenceWidthMm({ area, boundary: outline }, 0.5)!;
    expect(width * (width / 0.5) * 0.75).toBeCloseTo(landAreaMm2(area)!, 6);
  });

  test("cannot calibrate a missing, crossed or degenerate boundary or invalid area", () => {
    const [a, b, c, d] = boundary;
    for (const outline of [[], [a, b], [a, b, b, d], [a, b, d, c], [a, b, { x: 1, y: a.y }]]) {
      expect(plotReferenceWidthMm({ area, boundary: outline }, 2)).toBeNull();
    }
    for (const aana of [0, -1, NaN, Infinity]) {
      expect(plotReferenceWidthMm({ area: { ...area, aana }, boundary }, 2)).toBeNull();
    }
    expect(landAreaMm2({ ...area, daam: -0.1 })).toBeNull();
  });
});
