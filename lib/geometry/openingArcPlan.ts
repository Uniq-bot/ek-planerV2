import type { OpeningObject, Point2D, WallObject } from "@/types/objects";
import { rotatePoint } from "./math";
import { getWallPoseAtOffset } from "./wall";
import { getWallArcLength, wallArcLengthFromOffset, wallArcOffsetFromLength } from "./wallArc";

export function openingArcPlan(
  obj: Pick<OpeningObject, "offsetFromWallCenter" | "width" | "x" | "y" | "rotation">,
  wall: WallObject,
  paddingMm = 0,
): { left: Point2D[]; right: Point2D[] } {
  const wallHalfLength = getWallArcLength(wall) / 2;
  const center = wallArcLengthFromOffset(wall, obj.offsetFromWallCenter);
  const start = Math.max(-wallHalfLength, center - obj.width / 2);
  const end = Math.min(wallHalfLength, center + obj.width / 2);
  const segments = Math.max(8, Math.min(64, Math.ceil((end - start) / 35)));
  const left: Point2D[] = [], right: Point2D[] = [];
  const half = wall.depth / 2 + paddingMm;
  for (let i = 0; i <= segments; i++) {
    const s = start + (end - start) * i / segments;
    const p = getWallPoseAtOffset(wall, wallArcOffsetFromLength(wall, s));
    const angle = p.rotation * Math.PI / 180;
    const nx = -Math.sin(angle) * half, ny = Math.cos(angle) * half;
    left.push(rotatePoint({ x: p.x - nx - obj.x, y: p.y - ny - obj.y }, -obj.rotation));
    right.push(rotatePoint({ x: p.x + nx - obj.x, y: p.y + ny - obj.y }, -obj.rotation));
  }
  return { left, right };
}
