jest.mock("nanoid", () => ({ nanoid: () => "precision-test" }));

import { applyNudgeDelta, mmRound, resolveNudgeStepMm } from "./precision";
import { computeSnap } from "@/lib/snapping/snapEngine";
import { createFloorSurface, createWallFromEndpoints } from "./objectFactory";
import { getWallEndpoints } from "./wall";
import { DEFAULT_PROJECT_SETTINGS } from "@/types/project";

test("all default keyboard increments move by 0.0001 mm without rounding it away", () => {
  for (const [shiftKey, ctrlOrMetaKey] of [[false, false], [true, false], [false, true]]) {
    expect(resolveNudgeStepMm({ shiftKey, ctrlOrMetaKey })).toBe(0.0001);
  }
  let point = { x: 1234.5678, y: -2000 };
  for (let i = 0; i < 100; i++) point = applyNudgeDelta(point, 0.0001, 0, DEFAULT_PROJECT_SETTINGS);
  expect(point.x).toBeCloseTo(1234.5778, 7);
  expect(mmRound(0.0001)).toBe(0.0001);
});

test("the visible 500 mm grid cannot cause coarse drawing jumps", () => {
  const result = computeSnap({ rawPoint: { x: 123.4567, y: 789.1234 }, objects: [], settings: DEFAULT_PROJECT_SETTINGS, effectiveScale: 0.1 });
  expect(result.point).toEqual({ x: 123.4567, y: 789.1234 });
  const nearbyWall = createWallFromEndpoints({ x: 0, y: 0 }, { x: 1000, y: 0 }, DEFAULT_PROJECT_SETTINGS);
  const nearEndpoint = computeSnap({ rawPoint: { x: 0.0123, y: 0.0456 }, objects: [nearbyWall], settings: DEFAULT_PROJECT_SETTINGS, effectiveScale: 0.1 });
  expect(nearEndpoint.point).toEqual({ x: 0.0123, y: 0.0456 });
});

test("new walls and floors retain fractional millimetres", () => {
  const wall = createWallFromEndpoints({ x: 10.0001, y: 20.0002 }, { x: 1010.0003, y: 20.0002 }, DEFAULT_PROJECT_SETTINGS);
  expect(wall.width).toBeCloseTo(1000.0002, 7);
  expect(getWallEndpoints(wall).start).toEqual({ x: 10.0001, y: 20.0002 });
  const floor = createFloorSurface([{ x: 0, y: 0 }, { x: 1000.0001, y: 0 }, { x: 1000.0001, y: 2000.0002 }, { x: 0, y: 2000.0002 }], "floor");
  expect(floor.width).toBe(1000.0001);
  expect(floor.depth).toBe(2000.0002);
});
