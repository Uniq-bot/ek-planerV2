import type { OpeningObject, PlanObject, Point2D, WallObject } from "@/types/objects";
import { isOpeningObject, isWallObject } from "@/types/objects";
import { degToRad, distanceBetween, midpoint, projectPointOntoSegment, radToDeg } from "./math";

function roundClean(v: number): number {
  const r = Math.round(v * 1000) / 1000;
  return Object.is(r, -0) ? 0 : r;
}

export function getWallEndpoints(wall: Pick<WallObject, "x" | "y" | "width" | "rotation">): {
  start: Point2D;
  end: Point2D;
} {
  const rad = degToRad(wall.rotation);
  const half = wall.width / 2;
  const dx = Math.cos(rad) * half;
  const dy = Math.sin(rad) * half;
  return {
    start: { x: roundClean(wall.x - dx), y: roundClean(wall.y - dy) },
    end: { x: roundClean(wall.x + dx), y: roundClean(wall.y + dy) },
  };
}

export function wallGeometryFromEndpoints(
  start: Point2D,
  end: Point2D
): { x: number; y: number; width: number; rotation: number } {
  const center = midpoint(start, end);
  const width = Math.max(10, distanceBetween(start, end));
  const rotation = radToDeg(Math.atan2(end.y - start.y, end.x - start.x));
  return {
    x: center.x,
    y: center.y,
    width,
    rotation,
  };
}

/**
 * Keeps a WallObject's center/width/rotation and startPoint/endPoint synchronized.
 */
export function syncWallGeometryFields(
  wall: WallObject,
  patch?: Partial<WallObject>
): WallObject {
  const merged = (patch ? { ...wall, ...patch } : { ...wall }) as WallObject;

  const updatedEndpointsOnly =
    Boolean(patch) &&
    (patch?.startPoint !== undefined || patch?.endPoint !== undefined) &&
    patch?.x === undefined &&
    patch?.y === undefined &&
    patch?.width === undefined &&
    patch?.rotation === undefined &&
    Boolean(merged.startPoint && merged.endPoint);

  if (updatedEndpointsOnly && merged.startPoint && merged.endPoint) {
    const geom = wallGeometryFromEndpoints(merged.startPoint, merged.endPoint);
    merged.x = geom.x;
    merged.y = geom.y;
    merged.width = Math.round(geom.width);
    merged.rotation = Number(geom.rotation.toFixed(2));
  }

  const endpoints = getWallEndpoints(merged);
  merged.startPoint = endpoints.start;
  merged.endPoint = endpoints.end;
  return merged;
}

export function computeOpeningWorldPose(
  wall: WallObject,
  offsetFromWallCenter: number,
  openingWidth: number
): {
  x: number;
  y: number;
  rotation: number;
  depth: number;
  clampedOffset: number;
} {
  const maxOffset = Math.max(0, wall.width / 2 - openingWidth / 2);
  const clampedOffset = Math.max(-maxOffset, Math.min(maxOffset, offsetFromWallCenter));
  const rad = degToRad(wall.rotation);
  return {
    x: roundClean(wall.x + Math.cos(rad) * clampedOffset),
    y: roundClean(wall.y + Math.sin(rad) * clampedOffset),
    rotation: wall.rotation,
    depth: wall.depth,
    clampedOffset,
  };
}

export function findNearestHostWall(
  point: Point2D,
  objects: PlanObject[],
  maxDistanceMm: number
): {
  wall: WallObject;
  projected: Point2D;
  offsetFromWallCenter: number;
  distance: number;
} | null {
  let best: {
    wall: WallObject;
    projected: Point2D;
    offsetFromWallCenter: number;
    distance: number;
  } | null = null;

  for (const obj of objects) {
    if (!isWallObject(obj) || !obj.visible) continue;
    const { start, end } = getWallEndpoints(obj);
    const proj = projectPointOntoSegment(point, start, end);
    const effectiveDist = Math.max(0, proj.distance - obj.depth / 2);
    if (effectiveDist <= maxDistanceMm && (!best || proj.distance < best.distance)) {
      best = {
        wall: obj,
        projected: proj.projected,
        offsetFromWallCenter: proj.offsetFromCenter,
        distance: proj.distance,
      };
    }
  }

  return best;
}

/**
 * Given updated wall fields, builds synchronized patch updates for all openings hosted by that wall.
 */
export function buildHostedOpeningUpdates(
  updatedWall: WallObject,
  allObjects: PlanObject[]
): Array<{ id: string; before: Partial<OpeningObject>; after: Partial<OpeningObject> }> {
  const updates: Array<{
    id: string;
    before: Partial<OpeningObject>;
    after: Partial<OpeningObject>;
  }> = [];

  for (const obj of allObjects) {
    if (!isOpeningObject(obj) || obj.hostWallId !== updatedWall.id) continue;
    const pose = computeOpeningWorldPose(updatedWall, obj.offsetFromWallCenter, obj.width);
    updates.push({
      id: obj.id,
      before: {
        x: obj.x,
        y: obj.y,
        rotation: obj.rotation,
        depth: obj.depth,
        offsetFromWallCenter: obj.offsetFromWallCenter,
      },
      after: {
        x: pose.x,
        y: pose.y,
        rotation: pose.rotation,
        depth: pose.depth,
        offsetFromWallCenter: pose.clampedOffset,
      },
    });
  }

  return updates;
}
