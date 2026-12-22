import type { Point2D, WallObject } from "@/types/objects";
import { mmRound } from "./precision";

type ArcWall = Pick<WallObject, "x" | "y" | "width" | "depth" | "rotation" | "arcSagittaMm">;

/** Signed distance from the middle of the chord toward local +Y. Limit to minor arcs. */
function clampSagitta(length: number, sagitta: number, minRadius = 0): number {
  if (length < 20 || !Number.isFinite(sagitta) || Math.abs(sagitta) < 1) return 0;
  const half = length / 2;
  const max = minRadius > half
    ? half * half / (minRadius + Math.sqrt(minRadius * minRadius - half * half))
    : half;
  return max < 1 ? 0 : Math.sign(sagitta) * Math.min(Math.abs(sagitta), max);
}

function wallArcGeometry(wall: ArcWall) {
  const sagittaMm = clampSagitta(wall.width, wall.arcSagittaMm ?? 0, wall.depth / 2 + 30);
  if (!sagittaMm) return null;
  const half = wall.width / 2;
  const sagitta = Math.abs(sagittaMm);
  const radius = (half * half + sagitta * sagitta) / (2 * sagitta);
  return { sagitta, radius, sign: Math.sign(sagittaMm), halfAngle: 2 * Math.atan2(sagitta, half) };
}

function clampTo(value: number, magnitude: number): number {
  return Math.max(-magnitude, Math.min(magnitude, value));
}

function arcThetaFromOffset(offsetMm: number, radius: number, halfAngle: number): number {
  return clampTo(Math.asin(clampTo(offsetMm / radius, 1)), halfAngle);
}

/** Full centerline length in millimetres (rather than its chord width). */
export function getWallArcLength(wall: ArcWall): number {
  const arc = wallArcGeometry(wall);
  return arc ? 2 * arc.radius * arc.halfAngle : wall.width;
}

/** Convert a stored signed chord offset into signed distance along the curve. */
export function wallArcLengthFromOffset(wall: ArcWall, offsetMm: number): number {
  const arc = wallArcGeometry(wall);
  return arc ? arc.radius * arcThetaFromOffset(offsetMm, arc.radius, arc.halfAngle) : clampTo(offsetMm, wall.width / 2);
}

/** Convert signed distance from the curve midpoint back to a stored chord offset. */
export function wallArcOffsetFromLength(wall: ArcWall, lengthMm: number): number {
  const arc = wallArcGeometry(wall);
  return arc ? arc.radius * Math.sin(clampTo(lengthMm / arc.radius, arc.halfAngle)) : clampTo(lengthMm, wall.width / 2);
}

export function getWallArcPoseAtOffset(wall: ArcWall, offsetMm: number): { x: number; y: number; rotation: number } {
  const radians = wall.rotation * Math.PI / 180;
  const xAxis = Math.cos(radians), yAxis = Math.sin(radians);
  const arc = wallArcGeometry(wall);
  const theta = arc ? arcThetaFromOffset(offsetMm, arc.radius, arc.halfAngle) : 0;
  const along = clampTo(offsetMm, wall.width / 2);
  const across = arc ? arc.sign * (arc.sagitta - 2 * arc.radius * Math.sin(theta / 2) ** 2) : 0;
  return {
    x: wall.x + xAxis * along - yAxis * across,
    y: wall.y + yAxis * along + xAxis * across,
    rotation: wall.rotation - (arc ? arc.sign * theta * 180 / Math.PI : 0),
  };
}

/** Closest point on the true circular centerline, expressed in signed chord mm. */
export function getWallArcClosestOffset(wall: ArcWall, point: Point2D): number {
  const radians = wall.rotation * Math.PI / 180;
  const xAxis = Math.cos(radians), yAxis = Math.sin(radians);
  const dx = point.x - wall.x, dy = point.y - wall.y;
  const along = dx * xAxis + dy * yAxis;
  const arc = wallArcGeometry(wall);
  if (!arc) return clampTo(along, wall.width / 2);
  const across = -dx * yAxis + dy * xAxis;
  const theta = clampTo(Math.atan2(along, arc.sign * across - arc.sagitta + arc.radius), arc.halfAngle);
  return arc.radius * Math.sin(theta);
}

export function getWallArcSagitta(wall: ArcWall, point: Point2D): number {
  const angle = wall.rotation * Math.PI / 180;
  const across = (point.y - wall.y) * Math.cos(angle) - (point.x - wall.x) * Math.sin(angle);
  return mmRound(clampSagitta(wall.width, across, wall.depth / 2 + 30));
}

export function getWallArcMidpoint(wall: ArcWall): Point2D {
  const angle = wall.rotation * Math.PI / 180;
  const sagitta = clampSagitta(wall.width, wall.arcSagittaMm ?? 0, wall.depth / 2 + 30);
  return {
    x: wall.x - Math.sin(angle) * sagitta,
    y: wall.y + Math.cos(angle) * sagitta,
  };
}

export function sampleArcBetween(start: Point2D, end: Point2D, sagittaMm: number): Point2D[] {
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  const signed = clampSagitta(length, sagittaMm);
  if (!signed) return [start, end];
  const half = length / 2;
  const sagitta = Math.abs(signed);
  const radius = (half * half + sagitta * sagitta) / (2 * sagitta);
  const halfAngle = 2 * Math.atan2(sagitta, half);
  const ux = (end.x - start.x) / length;
  const uy = (end.y - start.y) / length;
  const mx = (start.x + end.x) / 2;
  const my = (start.y + end.y) / 2;
  // Bound angular error on tight bends without creating tiny wall junctions.
  const target = Math.max(2, Math.ceil(halfAngle * 2 / (Math.PI / 36)), Math.ceil(length / 300));
  const count = Math.max(2, Math.floor(Math.min(72, target + target % 2, length / 22) / 2) * 2);
  const points = [start];
  for (let i = 1; i < count; i++) {
    const theta = (i * 2 / count - 1) * halfAngle;
    const along = radius * Math.sin(theta);
    const across = Math.sign(signed) * (sagitta - 2 * radius * Math.sin(theta / 2) ** 2);
    points.push({ x: mx + ux * along - uy * across, y: my + uy * along + ux * across });
  }
  points.push(end);
  return points;
}

export function getWallArcPoints(wall: ArcWall): Point2D[] {
  const angle = wall.rotation * Math.PI / 180;
  const dx = Math.cos(angle) * wall.width / 2;
  const dy = Math.sin(angle) * wall.width / 2;
  return sampleArcBetween(
    { x: mmRound(wall.x - dx), y: mmRound(wall.y - dy) },
    { x: mmRound(wall.x + dx), y: mmRound(wall.y + dy) },
    clampSagitta(wall.width, wall.arcSagittaMm ?? 0, wall.depth / 2 + 30),
  );
}

/** Refine an interior crossing found on the display polyline to the true circle. */
export function refineArcCrossing(curve: ArcWall, line: ArcWall, hit: Point2D): Point2D {
  const arc = wallArcGeometry(curve);
  if (!arc || wallArcGeometry(line)) return hit;
  const angle = curve.rotation * Math.PI / 180;
  const offset = arc.sign * (arc.sagitta - arc.radius);
  const dx = curve.x - offset * Math.sin(angle) - line.x;
  const dy = curve.y + offset * Math.cos(angle) - line.y;
  const heading = line.rotation * Math.PI / 180;
  const ux = Math.cos(heading), uy = Math.sin(heading);
  const along = dx * ux + dy * uy;
  const across = dy * ux - dx * uy;
  const discriminant = arc.radius ** 2 - across ** 2;
  if (discriminant < 0) return hit;
  const at = (hit.x - line.x) * ux + (hit.y - line.y) * uy;
  const root = along + (at < along ? -1 : 1) * Math.sqrt(discriminant);
  // Never move a physical endpoint or snap a near miss to a distant root.
  if (Math.max(Math.abs(at), Math.abs(root)) >= line.width / 2 - 0.001 || Math.abs(root - at) > 20) return hit;
  const point = { x: mmRound(line.x + root * ux), y: mmRound(line.y + root * uy) };
  const onArc = getWallArcPoseAtOffset(curve, getWallArcClosestOffset(curve, point));
  return Math.hypot(point.x - onArc.x, point.y - onArc.y) < 0.001 ? point : hit;
}
