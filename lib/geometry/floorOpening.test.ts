import { isPolygonContained, polygonsOverlap, rectanglePolygon } from "./floorOpening";

describe("floor opening polygons", () => {
  test("rotates rectangular openings around their saved centre", () => {
    const points = rectanglePolygon(1000, 2000, 400, 200, 90);
    expect(points).toEqual([
      { x: 1100, y: 1800 },
      { x: 1100, y: 2200 },
      { x: 900, y: 2200 },
      { x: 900, y: 1800 },
    ]);
  });

  test("rejects a hole edge that crosses outside a concave slab outline", () => {
    const lShapedPerimeter = [
      { x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 4 },
      { x: 4, y: 4 }, { x: 4, y: 10 }, { x: 0, y: 10 },
    ];
    const triangle = [
      { x: 2, y: 8 }, { x: 8, y: 2 }, { x: 1, y: 1 },
    ];
    expect(isPolygonContained(triangle, lShapedPerimeter)).toBe(false);
  });

  test("allows a fully contained hole and distinguishes overlap from a shared edge", () => {
    const outer = rectanglePolygon(0, 0, 4000, 3000);
    const opening = rectanglePolygon(0, 0, 1000, 1000);
    const adjacentRoom = rectanglePolygon(4000, 0, 2000, 3000);
    const overlappingRoom = rectanglePolygon(2500, 0, 2000, 3000);

    expect(isPolygonContained(opening, outer)).toBe(true);
    expect(polygonsOverlap(outer, adjacentRoom)).toBe(false);
    expect(polygonsOverlap(outer, overlappingRoom)).toBe(true);
  });
});
