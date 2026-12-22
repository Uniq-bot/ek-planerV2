jest.mock("nanoid", () => ({ nanoid: () => "dimension" }));
import { createMeasurementDimension, createWallFromEndpoints } from "@/lib/geometry/objectFactory";
import { DEFAULT_PROJECT_SETTINGS } from "@/types/project";
import { getWallArcLength } from "@/lib/geometry/wallArc";
import { buildSyncedMeasurementPatch } from "@/lib/history/historyManager";
import { attachWallDimension, draftEnd, newWallSpan, wallLengths, wallRun } from "./liveDimensions";

const start = { x: 0, y: 0 };
const end = { x: 3000, y: 0 };
const corner = { x: 3000, y: 4000 };
const wall = { ...createWallFromEndpoints(start, end, DEFAULT_PROJECT_SETTINGS), id: "wall" };

test("a typed linear distance is projected before applying the requested length", () => {
  expect(draftEnd("linear-dimension", start, corner, 9144)).toEqual({ x: 0, y: 9144 });
  expect(draftEnd("linear-dimension", corner, start, 4000)).toEqual(end);
  expect(draftEnd("aligned-dimension", start, corner, 10000)).toEqual({ x: 6000, y: 8000 });
  expect(draftEnd("wall", end, end, 500)).toEqual({ x: 3500, y: 0 });
});

test("chain counts the closing edge once and floor totals use arc length", () => {
  expect(wallRun([start, end, corner], start)).toEqual({ segment: 5000, chain: 12000 });
  const arc = { ...wall, arcSagittaMm: 1500, id: "curve", floorId: "A" };
  const upper = { ...wall, id: "upper", floorId: "B" };
  const totals = wallLengths([wall, arc, upper], "A", new Set(["curve", "upper"]));
  expect(totals.selection).toBeCloseTo(1500 * Math.PI);
  expect(totals.floor).toBeCloseTo(3000 + getWallArcLength(arc));
  expect(totals.project).toBeCloseTo(6000 + getWallArcLength(arc));
});

test("at a shared corner the complete span owns the dimension and fractional edits stay precise", () => {
  const adjacent = { ...createWallFromEndpoints(end, corner, DEFAULT_PROJECT_SETTINGS), id: "other" };
  const dim = attachWallDimension(createMeasurementDimension("aligned-dimension", start, end), [adjacent, wall], start, end);
  expect(dim.attachedRefs?.map(ref => ref.objectId)).toEqual(["wall", "wall"]);
  const patch = buildSyncedMeasurementPatch(dim, new Map([[wall.id, { ...wall, width: 3512.75 }]]));
  expect(patch?.width).toBe(3512.75);
  expect(patch?.points).toEqual([{ x: -1756.375, y: 0 }, { x: 1756.375, y: 0 }]);
});

test("retracing a split wall only adds new centerline to the projected floor total", () => {
  const walls = [wall, { ...wall, id: "second", x: 4500 }, { ...wall, floorId: "B", x: 7500 }];
  expect(newWallSpan(start, { x: 7500, y: 0 }, walls, "A")).toBe(1500);
  expect(newWallSpan(end, start, walls, "A")).toBe(0);
  expect(newWallSpan(end, corner, walls, "A")).toBe(4000);
});
