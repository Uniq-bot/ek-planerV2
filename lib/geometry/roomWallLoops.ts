import type { Point2D, RoomObject, WallObject } from "@/types/objects";
import { computeWallTopology, type DetectedWallLoop } from "./wallJoins";
import { isPolygonContained, isSimplePolygon, pointInPolygon, roomFootprint, signedPolygonArea } from "./floorOpening";

import { isSmallerFinish } from "./floorFit";
import { distanceBetween, projectPointOntoSegment } from "./math";
import { getWallEndpoints } from "./wall";
import { getWallArcMidpoint, getWallArcPoints, sampleArcBetween } from "./wallArc";

function boundariesCoincide(a: Point2D[], b: Point2D[]): boolean {
  const closeToBoundary = (p: Point2D, polygon: Point2D[]) => polygon.some((start, i) =>
    projectPointOntoSegment(p, start, polygon[(i + 1) % polygon.length]).distance <= 175
  );
  return a.every((p) => closeToBoundary(p, b)) && b.every((p) => closeToBoundary(p, a));
}

function roomLoopMatchScore(room: RoomObject, loopPoints: Point2D[]): number | null {
  const roomPolygon = roomFootprint(room);
  const roomArea = Math.abs(signedPolygonArea(roomPolygon));
  const loopArea = Math.abs(signedPolygonArea(loopPoints));
  if (roomArea <= 0 || loopArea <= 0 || loopPoints.length < 3) return null;

  const loopToRoomAreaRatio = loopArea / roomArea;
  const loopInsideRoom = isPolygonContained(loopPoints, roomPolygon);
  const roomInsideLoop = isPolygonContained(roomPolygon, loopPoints);
  const centerDistance = Math.hypot(room.x - loopPoints.reduce((sum, point) => sum + point.x, 0) / loopPoints.length,
    room.y - loopPoints.reduce((sum, point) => sum + point.y, 0) / loopPoints.length);
  const centerTolerance = Math.max(room.width, room.depth) * 0.2;
  const similarArea = loopToRoomAreaRatio >= 0.7 && loopToRoomAreaRatio <= 1.3;
  const nearSameFootprint = similarArea && centerDistance <= centerTolerance;

  // Prefer a wall-face loop contained by the room's 2D rectangle. If the room
  // rectangle sits inside a much larger perimeter, it is likely an individual
  // room in a larger plan and must retain its own rectangle instead.
  const wallRoomPerimeter = loopInsideRoom && loopToRoomAreaRatio >= 0.2;
  if (!wallRoomPerimeter && !(roomInsideLoop && loopToRoomAreaRatio <= 1.5) && !nearSameFootprint) {
    return null;
  }

  return Math.abs(Math.log(loopToRoomAreaRatio)) + centerDistance / Math.max(room.width, room.depth, 1) * 0.5;
}

export function assignWallLoopFootprints(
  rooms: RoomObject[],
  loops: DetectedWallLoop[]
): Map<string, { loopIndex: number; points: Point2D[]; hasCurvedWall: boolean }> {
  const candidates = rooms.flatMap((room) => loops.flatMap((loop, loopIndex) => {
    if (room.floorCurve || room.floorRegionParentId) return [];
    if (room.manualFloor) {
      if (!room.floorSurfaceEnabled || Math.abs(room.elevationMm) > 1) return [];
      const outline = roomFootprint(room);
      if (loop.chordPolygon) {
        if (isSmallerFinish(outline, loop.innerPolygon)) return [];
        if (!boundariesCoincide(outline, loop.chordPolygon) &&
            !sameOutlineExtents(room, outline, loop.innerPolygon)) return [];
      } else if (!boundariesCoincide(outline, loop.centerlinePolygon) ||
                 !isPolygonContained(loop.innerPolygon, outline)) return [];
    }
    const score = roomLoopMatchScore(room, loop.chordPolygon ?? loop.innerPolygon) ??
      (loop.chordPolygon ? roomLoopMatchScore(room, loop.innerPolygon) : null);
    return score === null ? [] : [{ roomId: room.id, loopIndex, score }];
  })).sort((a, b) => a.score - b.score);
  const roomIds = new Set<string>();
  const loopIndexes = new Set<number>();
  const assigned = new Map<string, { loopIndex: number; points: Point2D[]; hasCurvedWall: boolean }>();

  for (const candidate of candidates) {
    if (roomIds.has(candidate.roomId) || loopIndexes.has(candidate.loopIndex)) continue;
    roomIds.add(candidate.roomId);
    loopIndexes.add(candidate.loopIndex);
    assigned.set(candidate.roomId, {
      loopIndex: candidate.loopIndex,
      points: loops[candidate.loopIndex].innerPolygon.map((point) => ({ ...point })),
      hasCurvedWall: Boolean(loops[candidate.loopIndex].chordPolygon),
    });
  }
  return assigned;
}


function sameOutlineExtents(room: RoomObject, outline: Point2D[], candidate: Point2D[]) {
  const box = (polygon: Point2D[]) => {
    const xs = polygon.map((p) => p.x), ys = polygon.map((p) => p.y);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  };
  const roomBounds = box(outline);
  const wallBounds = box(candidate);
  const areaRatio = Math.abs(signedPolygonArea(candidate) / signedPolygonArea(outline));
  const relativeTolerance = Math.min(160, Math.min(room.width, room.depth) * 0.08);
  return areaRatio >= 0.62 && areaRatio <= 1.05 &&
    roomBounds.every((value, index) => Math.abs(value - wallBounds[index]) <= relativeTolerance);
}

/** Recover the intended room perimeter without adjacent walls that cross its boundary. */
export function recoverCurvedRoomPerimeter(room: RoomObject, walls: WallObject[]): Point2D[] | undefined {
  if (room.floorCurve || room.floorRegionParentId || Math.abs(room.elevationMm) > 1) return;
  const outline = roomFootprint(room);
  const edgeDistance = (point: Point2D) => Math.min(...outline.map((p, i) =>
    projectPointOntoSegment(point, p, outline[(i + 1) % outline.length]).distance
  ));
  const perimeterWalls = walls.filter((wall) => {
    if (Math.abs(wall.elevationMm) > 1) return false;
    const { start, end } = getWallEndpoints(wall);
    const tolerance = Math.min(210, wall.depth / 2 + 45);
    if (outline.some((p, i) => {
      const q = outline[(i + 1) % outline.length];
      return projectPointOntoSegment(start, p, q).distance <= tolerance &&
        projectPointOntoSegment(end, p, q).distance <= tolerance;
    })) return true;
    if (!wall.arcSagittaMm || edgeDistance(start) > tolerance || edgeDistance(end) > tolerance) return false;
    const arc = getWallArcPoints(wall);
    return edgeDistance(getWallArcMidpoint(wall)) <= tolerance &&
      arc.every((point) => pointInPolygon(point, outline) || edgeDistance(point) <= tolerance);
  });

  if (perimeterWalls.length < 2 || perimeterWalls.length === walls.length ||
      !perimeterWalls.some((wall) => wall.arcSagittaMm)) return;
  const loops = computeWallTopology(perimeterWalls).loops.filter((loop) => loop.chordPolygon);
  const match = loops.find((loop) =>
    boundariesCoincide(outline, loop.chordPolygon!) ||
    sameOutlineExtents(room, outline, loop.innerPolygon)
  );
  return match?.innerPolygon;
}

/** A standalone floor follows a wall only when its whole edge already lines up. */
export function followCurvedFloorEdges(room: RoomObject, walls: WallObject[]): Point2D[] | undefined {
  if (!room.floorSurfaceEnabled || room.floorCurve || room.floorRegionParentId || Math.abs(room.elevationMm) > 1) return;
  const outline = roomFootprint(room);
  let bent = false;
  const result = outline.flatMap((start, i) => {
    const end = outline[(i + 1) % outline.length];
    const edgeLength = distanceBetween(start, end);
    if (edgeLength < 100) return [start];
    for (const wall of walls) {
      if (!wall.arcSagittaMm || Math.abs(wall.elevationMm) > 1) continue;
      const ends = getWallEndpoints(wall);
      const forward = distanceBetween(ends.start, start) + distanceBetween(ends.end, end) <=
        distanceBetween(ends.end, start) + distanceBetween(ends.start, end);
      const a = forward ? ends.start : ends.end, b = forward ? ends.end : ends.start;
      const tolerance = Math.min(250, wall.depth / 2 + 65);
      if (distanceBetween(a, start) > tolerance || distanceBetween(b, end) > tolerance) continue;
      const dx = (end.x - start.x) / edgeLength, dy = (end.y - start.y) / edgeLength;
      if (Math.abs(((b.x - a.x) * dy - (b.y - a.y) * dx) / wall.width) > 0.07) continue;
      bent = true;
      const midpoint = getWallArcMidpoint(wall);
      const sagitta = (midpoint.y - wall.y) * dx - (midpoint.x - wall.x) * dy;
      return sampleArcBetween(start, end, sagitta).slice(0, -1);
    }
    return [start];
  });
  if (bent && isSimplePolygon(result)) return result;
}
