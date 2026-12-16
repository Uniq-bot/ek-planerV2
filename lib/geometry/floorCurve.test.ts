jest.mock("nanoid", () => {
  let nextId = 0;
  return { nanoid: () => `floor-curve-${nextId++}` };
});

import { PlanObjectSchema } from "@/lib/validation/projectSchema";
import { createFloorSurface } from "./objectFactory";
import { floorEdgeSagitta, getFloorEdgeHandles, reshapeFloorEdge, validateFloorCurveLayout } from "./floorCurve";
import { rectanglePolygon, roomFootprint } from "./floorOpening";
import { polygonAreaMm2, rotatePoint } from "./math";

const floor = () => createFloorSurface(rectanglePolygon(5000, 3000, 4000, 2400), "ground", "Floor");

test("bows an edge of a rotated floor and keeps the endpoints, floor finish and four handles", () => {
  const room = { ...floor(), rotation: 35, floorTextureId: "oak" };
  const corners = roomFootprint(room);
  const handle = getFloorEdgeHandles(room)[0];
  const delta = rotatePoint({ x: 0, y: -800 }, room.rotation);
  const sagitta = floorEdgeSagitta(room, 0, { x: handle.x + delta.x, y: handle.y + delta.y });
  expect(sagitta).toBe(-800);
  const patch = reshapeFloorEdge(room, 0, sagitta);
  expect(patch).not.toBeNull();
  const curved = { ...room, ...patch };
  expect(curved.floorTextureId).toBe("oak");
  expect(getFloorEdgeHandles(curved)).toHaveLength(4);
  expect(getFloorEdgeHandles(curved)[0].x).toBeCloseTo(handle.x + delta.x);
  expect(getFloorEdgeHandles(curved)[0].y).toBeCloseTo(handle.y + delta.y);
  expect(polygonAreaMm2(roomFootprint(curved))).toBeGreaterThan(polygonAreaMm2(corners));
  for (const corner of corners) {
    expect(roomFootprint(curved).some((point) => Math.hypot(point.x - corner.x, point.y - corner.y) < 0.01)).toBe(true);
  }

  const straight = { ...curved, ...reshapeFloorEdge(curved, 0, 0) };
  expect(roomFootprint(straight)).toHaveLength(4);
  expect(polygonAreaMm2(roomFootprint(straight))).toBeCloseTo(polygonAreaMm2(corners));
});

test("rejects a bow that crosses an opposite floor edge", () => {
  const narrow = createFloorSurface(rectanglePolygon(0, 0, 4000, 1200), "ground", "Narrow floor");
  expect(reshapeFloorEdge(narrow, 0, 1800)).toBeNull();
});

test("does not let a finish bow outside its existing parent or across a neighboring surface", () => {
  const room = floor();
  const parent = createFloorSurface(rectanglePolygon(5000, 3000, 4400, 2800), "ground", "Parent");
  const region = { ...room, floorRegionParentId: parent.id };
  const curved = { ...region, ...reshapeFloorEdge(region, 0, -800) };
  expect(validateFloorCurveLayout(region, curved, [parent], [])).toMatch(/inside its parent/);
  const neighbor = createFloorSurface(rectanglePolygon(5000, 1100, 4400, 1000), "ground", "Neighbor");
  expect(validateFloorCurveLayout(room, curved, [neighbor], [])).toMatch(/overlap another floor/);
});

test("retains the editable edge metadata and sampled texture outline on save and reload", () => {
  const room = floor();
  const curved = { ...room, ...reshapeFloorEdge(room, 0, -400) };
  const saved = PlanObjectSchema.parse(JSON.parse(JSON.stringify(curved)));
  expect(saved.type).toBe("room");
  if (saved.type !== "room") throw new Error("Expected a floor");
  expect(saved.floorCurve).toEqual(curved.floorCurve);
  expect(saved.polygonPoints).toEqual(curved.polygonPoints);
  expect(reshapeFloorEdge(saved, 0, -800)?.floorCurve?.vertices).toHaveLength(4);
});

test("a finish flush with all four walls can curve inward but never through the wall", () => {
  const room = floor();
  const walls = [{ id: "loop", points: roomFootprint(room) }];
  const inward = { ...room, ...reshapeFloorEdge(room, 0, 400) };
  const outward = { ...room, ...reshapeFloorEdge(room, 0, -400) };
  expect(validateFloorCurveLayout(room, inward, [], walls)).toBeNull();
  expect(validateFloorCurveLayout(room, outward, [], walls)).toMatch(/overlap/);
});
