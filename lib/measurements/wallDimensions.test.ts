import { buildCurvedWallDimension, formatWallDimension, uprightDimensionAngle } from "./wallDimensions";

const wall = { x: 0, y: 0, width: 4000, depth: 200, rotation: 0, arcSagittaMm: 2000 };

test("measures the exact centerline arc, not the chord or the inset visual guide", () => {
  const guide = buildCurvedWallDimension(wall, 0.1)!;
  expect(guide.lengthMm).toBeCloseTo(2000 * Math.PI, 8);
  expect(guide.labelLengthMm).toBeLessThan(guide.lengthMm);
  expect(guide.path).toContain(" A ");
  expect(guide.marks[0].face.x).toBeCloseTo(-1900, 8);
  expect(guide.marks[0].guide.x).toBeCloseTo(-1740, 8);
  expect(guide.marks[0].guide.y).toBeCloseTo(0, 8);
  expect(Math.hypot(...Object.values(guide.marks[0].outward))).toBeCloseTo(1);
});

test("preserves length across rotation and uses outward offsets instead of collapsing a tight arc", () => {
  const guide = buildCurvedWallDimension({ ...wall, rotation: 180, arcSagittaMm: -2000 }, 0.005)!;
  expect(guide.path).toContain(" A ");
  expect(guide.labelLengthMm).toBeGreaterThan(guide.lengthMm);
  expect(guide.lengthMm).toBeCloseTo(2000 * Math.PI, 8);
  expect(guide.labelAngle).toBe(0);
  expect(buildCurvedWallDimension({ ...wall, arcSagittaMm: 0 }, 0.1)).toBeNull();
  expect(uprightDimensionAngle(90)).toBe(-90);
  expect(uprightDimensionAngle(225)).toBe(45);
});

test("displays matching millimetre precision in mm, cm and m, without meaningless decimals", () => {
  expect(formatWallDimension(12_345.12, "mm")).toBe("12,345 mm");
  expect(formatWallDimension(12_345.12, "cm")).toBe("1,234.5 cm");
  expect(formatWallDimension(12_345.12, "m")).toBe("12.345 m");
  expect(formatWallDimension(2200, "cm")).toBe("220 cm");
});
