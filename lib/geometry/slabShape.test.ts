import { rectanglePolygon } from "./floorOpening";
import { createSlabShape, createSlabShapes } from "./slabShape";

jest.mock("three", () => {
  class MockPath {
    points: Array<[number, number]> = [];
    moveTo(x: number, y: number) { this.points.push([x, y]); }
    lineTo(x: number, y: number) { this.points.push([x, y]); }
    closePath() {}
  }
  class MockShape extends MockPath {
    holes: MockPath[] = [];
  }
  return { Path: MockPath, Shape: MockShape };
});

describe("architectural slab polygon geometry", () => {
  test("builds a clockwise Three.js hole path inside the slab outline", () => {
    const shape = createSlabShape({
      footprint: rectanglePolygon(0, 0, 4000, 3000),
      centerX: 0,
      centerY: 0,
      rotation: 0,
      insetMm: 0,
      openings: [rectanglePolygon(0, 0, 1000, 1000)],
    });
    const holePath = shape.holes[0] as unknown as { points: Array<[number, number]> };

    expect(shape.holes).toHaveLength(1);
    expect(holePath.points).toHaveLength(4);
    expect(holePath.points.every(([x, y]) => Math.abs(x) === 0.5 && Math.abs(y) === 0.5)).toBe(true);
  });

  test("retains multiple separate holes in one slab shape", () => {
    const shape = createSlabShape({
      footprint: rectanglePolygon(0, 0, 6000, 4000),
      centerX: 0,
      centerY: 0,
      rotation: 0,
      insetMm: 0,
      openings: [
        rectanglePolygon(-1500, 0, 1000, 1000),
        rectanglePolygon(1500, 0, 1000, 1000),
      ],
    });

    expect(shape.holes).toHaveLength(2);
  });
});

test("a finish spanning opposite walls splits the underlying slab into two solid pieces", () => {
  const pieces = createSlabShapes({
    footprint: rectanglePolygon(0, 0, 4000, 3000),
    centerX: 0, centerY: 0, rotation: 0, insetMm: 0,
    openings: [rectanglePolygon(0, 0, 1000, 3000)],
  });
  expect(pieces).toHaveLength(2);
  expect(pieces.every(shape => shape.holes.length === 0)).toBe(true);
});
