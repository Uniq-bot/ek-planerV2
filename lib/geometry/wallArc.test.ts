import type { OpeningObject, WallObject } from "@/types/objects";
import { PlanObjectSchema } from "@/lib/validation/projectSchema";
import { buildHostedOpeningUpdates, computeOpeningWorldPose, findNearestHostWall, getWallPoseAtOffset } from "./wall";
import {
  getWallArcLength, getWallArcMidpoint, getWallArcPoints, getWallArcSagitta, sampleArcBetween,
  wallArcLengthFromOffset, wallArcOffsetFromLength,
} from "./wallArc";
import { computeWallTopology } from "./wallJoins";

const wall: WallObject = {
  id: "arc", type: "wall", name: "Wall", layerId: "walls", material: "concrete",
  x: 500, y: 500, rotation: 90, width: 2000, depth: 150,
  height: 2700, elevationMm: 0, locked: false, visible: true, arcSagittaMm: 850,
};

test("bends about the unchanged endpoints in world space and persists the signed offset", () => {
  const points = getWallArcPoints(wall);
  expect(points[0]).toEqual({ x: 500, y: -500 });
  expect(points.at(-1)).toEqual({ x: 500, y: 1500 });
  expect(getWallArcMidpoint(wall).x).toBeCloseTo(-350);
  expect(getWallArcMidpoint(wall).y).toBeCloseTo(500);
  expect(points[points.length >> 1].x).toBeCloseTo(-350);
  expect(getWallArcSagitta(wall, { x: -350, y: 1025 })).toBe(850);
  expect(getWallArcSagitta(wall, { x: 500, y: 1100 })).toBe(0);
  expect(getWallArcSagitta(wall, { x: 4000, y: 1100 })).toBe(-1000);
  expect(PlanObjectSchema.parse(wall)).toMatchObject({ arcSagittaMm: 850 });
});

test("snaps against the curve instead of its chord and can opt out of curved hosting", () => {
  const midpoint = getWallArcMidpoint(wall);
  expect(findNearestHostWall(midpoint, [wall], 5, false)).toBeNull();
  expect(findNearestHostWall(midpoint, [wall], 5, true)?.distance).toBeCloseTo(0);
  expect(findNearestHostWall({ x: wall.x, y: wall.y }, [wall], 5, true)).toBeNull();
  const facets = computeWallTopology([wall]).renderByWallId.get(wall.id)!.subSegments;
  expect(facets).toHaveLength(getWallArcPoints(wall).length - 1);
  expect(facets.slice(1).every((segment) => segment.startConnected)).toBe(true);
});

test("manual floor curve uses a circular edge and rounds both directions", () => {
  const start = { x: 0, y: 0 }, end = { x: 2000, y: 0 };
  for (const side of [-1, 1]) {
    const points = sampleArcBetween(start, end, side * 1000);
    expect(points[0]).toBe(start);
    expect(points.at(-1)).toBe(end);
    expect(points[(points.length - 1) / 2]).toEqual({ x: 1000, y: side * 1000 });
    expect(points.every((point) => Math.abs(Math.hypot(point.x - 1000, point.y) - 1000) < 0.0001)).toBe(true);
  }
});

test("persists chord offsets while opening angles follow rotated arcs in either direction", () => {
  for (const sagitta of [-850, 850]) {
    const curved = { ...wall, arcSagittaMm: sagitta };
    const length = getWallArcLength(curved);
    const distance = wallArcLengthFromOffset(curved, 550);

    expect(length).toBeGreaterThan(curved.width);
    expect(distance).toBeGreaterThan(550);
    expect(wallArcOffsetFromLength(curved, distance)).toBeCloseTo(550);
    expect(wallArcOffsetFromLength(curved, -distance)).toBeCloseTo(-550);
    expect(wallArcLengthFromOffset(curved, 1000)).toBeCloseTo(length / 2);

    const adjacent = getWallPoseAtOffset(curved, 550);
    const later = getWallPoseAtOffset(curved, 552);
    const tangent = Math.atan2(later.y - adjacent.y, later.x - adjacent.x) * 180 / Math.PI;
    expect(adjacent.rotation).toBeCloseTo(tangent, 0);
    expect(Math.sign(adjacent.rotation - curved.rotation)).toBe(-Math.sign(sagitta));
    const near = findNearestHostWall(adjacent, [curved], 0.1, true, 850)!;
    expect(near.wall).toBe(curved);
    expect(near.offsetFromWallCenter).toBeCloseTo(550, 3);
    expect(near.rotation).toBeCloseTo(adjacent.rotation, 3);
  }
});

test("clamps a wide opening to the actual arc ends and preserves its host pose when the wall moves", () => {
  const width = 1200;
  const nearEnd = getWallPoseAtOffset(wall, wall.width / 2);
  const hosted = findNearestHostWall(nearEnd, [wall], 0.01, true, width)!;
  const along = wallArcLengthFromOffset(wall, hosted.offsetFromWallCenter);

  expect(along + width / 2).toBeCloseTo(getWallArcLength(wall) / 2);
  expect(hosted.projected).toMatchObject({ x: expect.any(Number), y: expect.any(Number) });
  expect(hosted.projected).not.toMatchObject({ x: nearEnd.x, y: nearEnd.y });
  expect(findNearestHostWall(nearEnd, [wall], 0.01, true, getWallArcLength(wall) + 1)).toBeNull();

  const pose = computeOpeningWorldPose(wall, hosted.offsetFromWallCenter, width);
  const opening: OpeningObject = {
    ...wall, ...pose, type: "window", id: "w", hostWallId: wall.id, offsetFromWallCenter: pose.clampedOffset,
    width, sillHeight: 1000, doorSwing: "left-in",
  };
  expect(buildHostedOpeningUpdates({ ...wall, x: wall.x + 240 }, [opening])[0].after).toMatchObject({
    x: expect.closeTo(pose.x + 240, 4), y: pose.y, rotation: pose.rotation,
    offsetFromWallCenter: expect.closeTo(pose.clampedOffset, 4),
  });
});
