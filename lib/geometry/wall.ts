import {
  getWallArcClosestOffset, getWallArcLength, getWallArcPoseAtOffset,
  wallArcLengthFromOffset, wallArcOffsetFromLength,
} from "./wallArc";
import { mmRound } from "./precision";
import type { OpeningObject, PlanObject, Point2D, WallObject } from "@/types/objects";
import { isOpeningObject, isWallObject } from "@/types/objects";
import { degToRad, distanceBetween, midpoint, radToDeg } from "./math";

function roundClean(v: number): number {
  const r = mmRound(v);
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
    merged.width = mmRound(geom.width);
    merged.rotation = geom.rotation;
  }

  const endpoints = getWallEndpoints(merged);
  merged.startPoint = endpoints.start;
  merged.endPoint = endpoints.end;
  return merged;
}

/** Position and local tangent heading at a wall's stored signed chord offset. */
export function getWallPoseAtOffset(wall: WallObject, offsetMm: number): { x: number; y: number; rotation: number } {
  const pose = getWallArcPoseAtOffset(wall, offsetMm);
  return { ...pose, x: roundClean(pose.x), y: roundClean(pose.y) };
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
  const maxCenterLength = Math.max(0, (getWallArcLength(wall) - openingWidth) / 2);
  const centerLength = Math.max(
    -maxCenterLength,
    Math.min(maxCenterLength, wallArcLengthFromOffset(wall, offsetFromWallCenter)),
  );
  const clampedOffset = wallArcOffsetFromLength(wall, centerLength);
  return { ...getWallPoseAtOffset(wall, clampedOffset), depth: wall.depth, clampedOffset };
}

export function findNearestHostWall(
  point: Point2D,
  objects: PlanObject[],
  maxDistanceMm: number,
  allowCurved = true,
  openingWidthMm?: number,
): {
  wall: WallObject;
  projected: Point2D;
  offsetFromWallCenter: number;
  rotation: number;
  distance: number;
} | null {
  let best: ReturnType<typeof findNearestHostWall> = null;

  for (const wall of objects) {
    if (!isWallObject(wall) || !wall.visible) continue;
    if (!allowCurved && wall.arcSagittaMm) continue;
    if (openingWidthMm !== undefined && getWallArcLength(wall) + 0.0001 < openingWidthMm) continue;

    const offset = getWallArcClosestOffset(wall, point);
    const centerline = getWallPoseAtOffset(wall, offset);
    const distance = distanceBetween(point, centerline);
    const effectiveDist = Math.max(0, distance - wall.depth / 2);
    if (effectiveDist > maxDistanceMm || (best && distance >= best.distance)) continue;

    const pose = openingWidthMm === undefined ? null : computeOpeningWorldPose(wall, offset, openingWidthMm);
    best = {
      wall,
      projected: pose ? { x: pose.x, y: pose.y } : { x: centerline.x, y: centerline.y },
      offsetFromWallCenter: pose?.clampedOffset ?? offset,
      rotation: pose?.rotation ?? centerline.rotation,
      distance,
    };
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
