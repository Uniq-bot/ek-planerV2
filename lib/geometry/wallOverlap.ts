import { isWallObject, type PlanObject, type Point2D, type WallObject } from "@/types/objects";
import { mmRound } from "./precision";
import { getWallEndpoints, syncWallGeometryFields } from "./wall";
import { getWallArcPoints } from "./wallArc";

const TOLERANCE_MM = 1;
const FINISH_DIMENSION_EPS_MM = 0.0001;
const PARALLEL_SINE_TOLERANCE = 0.001;

export function sameWallFinish(a: WallObject, b: WallObject): boolean {
  if (a.material !== b.material || a.color !== b.color) return false;
  const first = a.wallMaterial;
  const second = b.wallMaterial;
  if (!first && !second) return true;
  if (!first || !second) {
    // Current default concrete is visually identical to legacy concrete with
    // no material assignment. Keep every non-default assignment distinct.
    const explicit = first ?? second;
    return a.material === "concrete" && explicit?.materialType === "concrete" &&
      !explicit.textureAssetId && !explicit.colorTint && explicit.roughness === 0.9;
  }
  // Material IDs are per-wall, but don't affect its finish.
  return first.materialType === second.materialType &&
    first.textureAssetId === second.textureAssetId &&
    first.colorTint === second.colorTint &&
    first.scaleX === second.scaleX && first.scaleY === second.scaleY &&
    first.roughness === second.roughness;
}

type WallLane = Pick<WallObject, "x" | "y" | "width" | "depth" | "rotation">;

function parallelLaneOverlap(a: WallLane, b: WallLane): boolean {
  const angle = a.rotation * Math.PI / 180;
  const relativeAngle = (b.rotation - a.rotation) * Math.PI / 180;
  if (Math.abs(Math.sin(relativeAngle)) > PARALLEL_SINE_TOLERANCE) return false;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const along = dx * Math.cos(angle) + dy * Math.sin(angle);
  const across = -dx * Math.sin(angle) + dy * Math.cos(angle);
  const bHalfLength = Math.abs(Math.cos(relativeAngle)) * b.width / 2;
  const overlap = Math.min(a.width / 2, along + bHalfLength) - Math.max(-a.width / 2, along - bHalfLength);
  return overlap > TOLERANCE_MM && (a.depth + b.depth) / 2 - Math.abs(across) > TOLERANCE_MM;
}

function sameWallFloor(a: WallObject, b: WallObject, activeFloorId: string): boolean {
  return (a.floorId ?? activeFloorId) === (b.floorId ?? activeFloorId);
}

function isCurved(wall: WallObject): boolean {
  return Math.abs(wall.arcSagittaMm ?? 0) >= TOLERANCE_MM;
}

function wallLanes(wall: WallObject): WallLane[] {
  if (!isCurved(wall)) return [wall];
  // The same path constructs the rendered wall. Its empty chord is not a lane.
  const points = getWallArcPoints(wall);
  return points.slice(1).map((end, index) => {
    const start = points[index];
    return {
      x: (start.x + end.x) / 2,
      y: (start.y + end.y) / 2,
      width: Math.hypot(end.x - start.x, end.y - start.y),
      rotation: Math.atan2(end.y - start.y, end.x - start.x) * 180 / Math.PI,
      depth: wall.depth,
    };
  });
}

// Crossings and corners are valid. Only walls running over the same lane
// are rejected: a second solid wall would otherwise fill hosted openings.
export function wallsOverlapAlongLane(a: WallObject, b: WallObject, activeFloorId: string): boolean {
  if (!sameWallFloor(a, b, activeFloorId)) return false;
  if (Math.min(a.elevationMm + a.height, b.elevationMm + b.height) - Math.max(a.elevationMm, b.elevationMm) <= TOLERANCE_MM) return false;
  if (!isCurved(a) && !isCurved(b)) return parallelLaneOverlap(a, b);
  const otherLanes = wallLanes(b);
  return wallLanes(a).some((first) => otherLanes.some((other) => parallelLaneOverlap(first, other)));
}

type Interval = { left: number; right: number };

function wallsCanShareRun(wall: WallObject, other: WallObject, activeFloorId: string) {
  return other.visible && other.id !== wall.id && !isCurved(other) &&
    sameWallFloor(wall, other, activeFloorId) && wall.layerId === other.layerId &&
    Math.abs(wall.height - other.height) <= FINISH_DIMENSION_EPS_MM &&
    Math.abs(wall.depth - other.depth) <= FINISH_DIMENSION_EPS_MM &&
    Math.abs(wall.elevationMm - other.elevationMm) <= FINISH_DIMENSION_EPS_MM &&
    sameWallFinish(wall, other);
}

function snapWallRun(wall: WallObject, objects: PlanObject[], activeFloorId: string): WallObject {
  if (wall.preciseWallEnds) return wall;
  const ends = getWallEndpoints(wall);
  let best: WallObject = wall;
  let bestDistance = Math.min(45, wall.depth / 3);
  for (const other of objects) {
    if (!isWallObject(other) || other.preciseWallEnds || !wallsCanShareRun(wall, other, activeFloorId)) continue;
    const angle = other.rotation * Math.PI / 180;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    if (Math.abs(Math.sin((wall.rotation - other.rotation) * Math.PI / 180)) > 0.035) continue;
    const across = (p: Point2D) => -(p.x - other.x) * dy + (p.y - other.y) * dx;
    const along = (p: Point2D) => (p.x - other.x) * dx + (p.y - other.y) * dy;
    const distance = Math.max(Math.abs(across(ends.start)), Math.abs(across(ends.end)));
    if (distance > bestDistance) continue;
    const a = along(ends.start), b = along(ends.end);
    if (Math.min(other.width / 2, Math.max(a, b)) - Math.max(-other.width / 2, Math.min(a, b)) <= 1) continue;
    const center = (a + b) / 2;
    bestDistance = distance;
    best = syncWallGeometryFields(wall, {
      x: other.x + center * dx, y: other.y + center * dy,
      width: Math.abs(b - a), rotation: other.rotation + (b < a ? 180 : 0),
    });
  }
  return best;
}

/** Remove only already covered, compatible intervals from a newly drawn straight wall. */
export function trimDrawnWallOverlaps(wall: WallObject, objects: PlanObject[], activeFloorId: string): WallObject[] {
  if (isCurved(wall)) return [wall];
  wall = snapWallRun(wall, objects, activeFloorId);

  const radians = wall.rotation * Math.PI / 180;
  const ux = Math.cos(radians);
  const uy = Math.sin(radians);
  const halfWidth = wall.width / 2;
  const along = (point: Point2D) => (point.x - wall.x) * ux + (point.y - wall.y) * uy;
  const across = (point: Point2D) => -(point.x - wall.x) * uy + (point.y - wall.y) * ux;
  const occupied: Interval[] = [];
  for (const other of objects) {
    if (!isWallObject(other) || !wallsCanShareRun(wall, other, activeFloorId) ||
        !parallelLaneOverlap(wall, other)) continue;
    const { start, end } = getWallEndpoints(other);
    if (Math.max(Math.abs(across(start)), Math.abs(across(end))) > TOLERANCE_MM) continue;
    const left = Math.max(-halfWidth, Math.min(along(start), along(end)));
    const right = Math.min(halfWidth, Math.max(along(start), along(end)));
    if (right - left > TOLERANCE_MM) occupied.push({ left, right });
  }
  if (occupied.length === 0) return [wall];

  occupied.sort((first, next) => first.left - next.left);
  const uncovered: Interval[] = [];
  let previous = -halfWidth;
  for (const { left, right } of occupied) {
    if (left - previous > TOLERANCE_MM) uncovered.push({ left: previous, right: left });
    previous = Math.max(previous, right);
  }
  if (halfWidth - previous > TOLERANCE_MM) uncovered.push({ left: previous, right: halfWidth });

  const usedIds = new Set(objects.map((object) => object.id));
  let suffix = 2;
  return uncovered.map(({ left, right }, index) => {
    const midpoint = (left + right) / 2;
    let id = wall.id;
    if (index > 0) {
      do {
        id = `${wall.id}-${suffix++}`;
      } while (usedIds.has(id));
    }
    return syncWallGeometryFields(wall, {
      id,
      ...(index > 0 && wall.wallMaterial ? { wallMaterial: { ...wall.wallMaterial, materialId: `${id}-finish` } } : {}),
      x: wall.x + ux * midpoint,
      y: wall.y + uy * midpoint,
      width: mmRound(right - left),
    });
  });
}

export function wallOverlapError(objects: PlanObject[], changedIds: Set<string>, activeFloorId: string): string | null {
  const walls = objects.filter(isWallObject);
  for (let i = 0; i < walls.length; i++) {
    for (let j = i + 1; j < walls.length; j++) {
      if (!changedIds.has(walls[i].id) && !changedIds.has(walls[j].id)) continue;
      if (wallsOverlapAlongLane(walls[i], walls[j], activeFloorId)) {
        return "Walls cannot overlap along the same line. Join their ends or use one wall so doors and windows remain clear.";
      }
    }
  }
  return null;
}
