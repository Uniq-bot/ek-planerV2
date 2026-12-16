import { fitFloorToWalls, floorBoxPoints, floorFitsInside, isSmallerFinish } from "./floorFit";
import { createFloorSurface } from "./objectFactory";
import { rectanglePolygon, roomFootprint } from "./floorOpening";
import { polygonAreaMm2 } from "./math";
import type { Point2D } from "@/types/objects";

jest.mock("nanoid", () => ({ nanoid: () => "fitted-floor" }));

function boundary(innerPolygon: Point2D[]) {
  return { innerPolygon, centerlinePolygon: innerPolygon };
}

const box = (x: number, y: number, x2: number, y2: number) =>
  floorBoxPoints({ x, y }, { x: x2, y: y2 });

test("a reverse drag keeps the room of the first click even when more area is across the divider", () => {
  const west = boundary(box(75, 75, 2925, 1925));
  const east = boundary(box(3075, 75, 5925, 1925));
  const fitted = fitFloorToWalls(box(4000, 1800, -500, -500), [west, east])!;
  const saved = createFloorSurface(fitted, "ground");
  expect(saved.width).toBe(925);
  expect(saved.depth).toBe(1725);
  expect(floorFitsInside(roomFootprint(saved), east.innerPolygon)).toBe(true);
});

test("a start on the wall centerline prefers the room on that wall", () => {
  const west = { centerlinePolygon: box(0, 0, 2000, 2000), innerPolygon: box(100, 100, 1900, 1900) };
  const east = boundary(box(2100, 100, 6000, 1900));
  expect(fitFloorToWalls(box(0, 0, 6000, 2000), [east, west])).toEqual(west.innerPolygon);
});

test("a pen stroke across a concave corner is cut along both wall faces", () => {
  const room = [{x:0,y:0},{x:3000,y:0},{x:3000,y:1000},{x:1000,y:1000},{x:1000,y:3000},{x:0,y:3000}];
  const pen = [{x:200,y:200},{x:2800,y:200},{x:200,y:2800}];
  const fitted = fitFloorToWalls(pen, [boundary(room)])!;
  expect(fitted).toContainEqual({ x: 1000, y: 1000 });
  expect(isSmallerFinish(fitted, room)).toBe(true);
  expect(floorFitsInside(pen, room)).toBe(false);
});

test("a surrounding box follows angled walls and survives saving as a polygon", () => {
  const rotated = rectanglePolygon(0, 0, 2900, 1500, 35);
  const fitted = fitFloorToWalls(box(-3000, -3000, 3000, 3000), [boundary(rotated)])!;
  const saved = createFloorSurface(fitted, "ground");
  expect(saved.polygonPoints).toHaveLength(4);
  expect(polygonAreaMm2(roomFootprint(saved))).toBeCloseTo(2900 * 1500);
  expect(floorFitsInside(roomFootprint(saved), rotated)).toBe(true);
  expect(isSmallerFinish(roomFootprint(saved), rotated)).toBe(false);
});

test("leaves smaller finishes and freestanding slabs alone", () => {
  const room = boundary(box(0, 0, 4000, 3000));
  for (const draft of [box(200, 250, 850, 800), box(4500, 0, 6000, 1200)]) {
    expect(fitFloorToWalls(draft, [room])).toBe(draft);
  }
  expect(fitFloorToWalls(box(0, 0, 0, 1000), [room])).toBeNull();
});
