import { insetPolygon } from "./insetPolygon";

describe("insetPolygon", () => {
  const rectangle = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 50 },
    { x: 0, y: 50 },
  ];

  test("moves each edge inward by the requested distance", () => {
    expect(insetPolygon(rectangle, 10)).toEqual([
      { x: 10, y: 10 },
      { x: 90, y: 10 },
      { x: 90, y: 40 },
      { x: 10, y: 40 },
    ]);
  });

  test("returns the original footprint if the inset would collapse it", () => {
    expect(insetPolygon(rectangle, 30)).toEqual(rectangle);
  });

  test("leaves the footprint unchanged when inset is zero", () => {
    expect(insetPolygon(rectangle, 0)).toEqual(rectangle);
  });

  test("keeps an irregular concave footprint valid while shrinking it", () => {
    const lShape = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 40 },
      { x: 40, y: 40 },
      { x: 40, y: 100 },
      { x: 0, y: 100 },
    ];
    const result = insetPolygon(lShape, 5);
    const area = (points: typeof lShape) => Math.abs(points.reduce((sum, point, index) => {
      const next = points[(index + 1) % points.length];
      return sum + point.x * next.y - next.x * point.y;
    }, 0) / 2);

    expect(result).toHaveLength(lShape.length);
    expect(result.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(true);
    expect(area(result)).toBeLessThan(area(lShape));
  });
});
