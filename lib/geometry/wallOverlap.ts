import { isWallObject, type PlanObject, type WallObject } from "@/types/objects";
import { getWallArcPoints } from "./wallArc";

const TOLERANCE_MM = 1;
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
