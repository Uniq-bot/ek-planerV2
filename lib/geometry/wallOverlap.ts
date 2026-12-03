import { isWallObject, type PlanObject, type WallObject } from "@/types/objects";

const TOLERANCE_MM = 1;

// Crossings and corners are valid. Only walls running over the same lane
// are rejected: a second solid wall would otherwise fill hosted openings.
export function wallsOverlapAlongLane(a: WallObject, b: WallObject, activeFloorId: string): boolean {
  if ((a.floorId ?? activeFloorId) !== (b.floorId ?? activeFloorId)) return false;
  if (Math.min(a.elevationMm + a.height, b.elevationMm + b.height) - Math.max(a.elevationMm, b.elevationMm) <= TOLERANCE_MM) return false;
  const angle = a.rotation * Math.PI / 180;
  const relativeAngle = (b.rotation - a.rotation) * Math.PI / 180;
  if (Math.abs(Math.sin(relativeAngle)) > 0.001) return false;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const along = dx * Math.cos(angle) + dy * Math.sin(angle);
  const across = -dx * Math.sin(angle) + dy * Math.cos(angle);
  const bHalfLength = Math.abs(Math.cos(relativeAngle)) * b.width / 2;
  const overlap = Math.min(a.width / 2, along + bHalfLength) - Math.max(-a.width / 2, along - bHalfLength);
  return overlap > TOLERANCE_MM && (a.depth + b.depth) / 2 - Math.abs(across) > TOLERANCE_MM;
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
