import type { Point2D } from "@/types/objects";
import { normalizeAngleDeg } from "./math";

/**
 * Constrains a drag delta (dx, dy) to pure horizontal or pure vertical movement
 * when Shift is held during object dragging.
 */
export function constrainAxisDelta(dx: number, dy: number): Point2D {
  if (Math.abs(dx) >= Math.abs(dy)) {
    return { x: dx, y: 0 };
  }
  return { x: 0, y: dy };
}

/**
 * Constrains a point relative to startPoint to pure horizontal or pure vertical axis.
 */
export function constrainAxisPoint(start: Point2D, current: Point2D): Point2D {
  const delta = constrainAxisDelta(current.x - start.x, current.y - start.y);
  return {
    x: start.x + delta.x,
    y: start.y + delta.y,
  };
}

/**
 * Constrains a two-point drawing segment from `start` to fixed angle increments (default 45 deg).
 */
import { GEOM_EPS } from "./precision";


/**
 * Constrains a box corner (Room, Rectangle, Stairs) to a square when Shift is held.
 */
export function constrainSquareCorner(start: Point2D, current: Point2D): Point2D {
  const dx = current.x - start.x;
  const dy = current.y - start.y;
  const side = Math.max(Math.abs(dx), Math.abs(dy));
  return {
    x: start.x + (dx >= 0 ? side : -side),
    y: start.y + (dy >= 0 ? side : -side),
  };
}

/**
 * Snaps an angle in degrees to fixed increments (e.g. 15 deg when Shift is held during rotation).
 */
export function constrainRotationAngle(
  angleDeg: number,
  incrementDeg = 15
): number {
  const snapped = Math.round(angleDeg / incrementDeg) * incrementDeg;
  return Number(normalizeAngleDeg(snapped).toFixed(2));
}
