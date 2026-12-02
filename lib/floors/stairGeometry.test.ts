import type { StructureObject } from "@/types/objects";
import { isSimplePolygon, signedPolygonArea } from "@/lib/geometry/floorOpening";
import { polygonBounds, stairFootprintLocal, stairOpeningFootprintLocal } from "./stairGeometry";

function stair(shape: NonNullable<StructureObject["stairShape"]>): StructureObject {
  return {
    id: shape,
    type: "stairs",
    name: shape,
    x: 0,
    y: 0,
    width: 3600,
    depth: 1800,
    height: 3000,
    elevationMm: 0,
    rotation: 0,
    layerId: "walls",
    visible: true,
    locked: false,
    material: "concrete",
    stairShape: shape,
    stepCount: 15,
    stepDepthMm: 240,
    landingCount: 1,
    spiralOuterRadiusMm: 1100,
  };
}

describe("stair clearance footprints", () => {
  test("uses an L-shaped polygon that follows both flights and the landing", () => {
    const points = stairFootprintLocal(stair("l-shaped"));
    expect(points).toHaveLength(6);
    expect(isSimplePolygon(points)).toBe(true);
    expect(polygonBounds(points)).toEqual({ width: 3600, depth: 1800 });
  });

  test("preserves the central return in a U-shaped opening", () => {
    const points = stairFootprintLocal(stair("u-shaped"));
    expect(points).toHaveLength(8);
    expect(isSimplePolygon(points)).toBe(true);
    expect(signedPolygonArea(points)).toBeLessThan(3600 * 1800);
    expect(polygonBounds(points)).toEqual({ width: 3600, depth: 1800 });
  });

  test("uses a circular spiral envelope and adds clearance to its actual radius", () => {
    const source = stair("spiral");
    const tread = stairFootprintLocal(source);
    const opening = stairOpeningFootprintLocal(source, 120);
    expect(tread).toHaveLength(48);
    expect(opening).toHaveLength(48);
    expect(polygonBounds(tread).width).toBe(2200);
    expect(polygonBounds(opening).width).toBe(2440);
    expect(isSimplePolygon(opening)).toBe(true);
  });

  test("clears a central pole even if its configured radius exceeds the tread radius", () => {
    const source = { ...stair("spiral"), spiralOuterRadiusMm: 350, centralPoleRadiusMm: 420 };
    const opening = stairOpeningFootprintLocal(source, 100);
    expect(polygonBounds(opening).width).toBe(1040);
  });

  test("expands L and U footprints by the requested clearance", () => {
    const l = stairOpeningFootprintLocal(stair("l-shaped"), 100);
    const u = stairOpeningFootprintLocal(stair("u-shaped"), 50);
    expect(isSimplePolygon(l)).toBe(true);
    expect(isSimplePolygon(u)).toBe(true);
    expect(polygonBounds(l)).toEqual({ width: 3800, depth: 2000 });
    expect(polygonBounds(u)).toEqual({ width: 3700, depth: 1900 });
  });

  test("adds clearance outside a straight flight's real tread run", () => {
    const source = stair("straight");
    const tread = stairFootprintLocal(source);
    const opening = stairOpeningFootprintLocal(source, 100);
    expect(polygonBounds(tread).width).toBeCloseTo(3585.6, 5);
    expect(polygonBounds(opening).width).toBeCloseTo(3785.6, 5);
    expect(polygonBounds(opening).depth).toBe(2000);
  });
});
