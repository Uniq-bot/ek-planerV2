import { getWallArcPoints } from "./wallArc";
// lib/geometry/math.ts
import { GEOM_EPS } from "./precision";
import type { Point2D, PlanObject } from "@/types/objects";

export function degToRad(d: number): number {
  return (d * Math.PI) / 180;
}
export function radToDeg(r: number): number {
  return (r * 180) / Math.PI;
}
export function normalizeAngleDeg(deg: number): number {
  const mod = ((deg % 360) + 360) % 360;
  return mod > 180 ? mod - 360 : mod;
}
export function distanceBetween(a: Point2D, b: Point2D): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}
export function midpoint(a: Point2D, b: Point2D): Point2D {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
export function rotatePoint(p: Point2D, deg: number, origin: Point2D = { x: 0, y: 0 }): Point2D {
  const rad = degToRad(deg);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = p.x - origin.x;
  const dy = p.y - origin.y;
  return { x: origin.x + dx * cos - dy * sin, y: origin.y + dx * sin + dy * cos };
}
/** Constrains segment end point from start to nearest 45-degree angle when Shift is held. */
export function snapAngle45(start: Point2D, end: Point2D): Point2D {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy);
  if (len < GEOM_EPS) return end;
  const angle = Math.atan2(dy, dx);
  const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
  return { x: start.x + Math.cos(snapped) * len, y: start.y + Math.sin(snapped) * len };
}
/** Projects point P onto line segment AB. */
export function projectPointOntoSegment(p: Point2D, a: Point2D, b: Point2D) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  const len = Math.sqrt(lenSq);
  if (lenSq < 1e-6) {
    return { projected: a, t: 0.5, distance: distanceBetween(p, a), offsetFromCenter: 0, length: 0 };
  }
  const tRaw = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  const t = Math.max(0, Math.min(1, tRaw));
  const projected = { x: a.x + t * dx, y: a.y + t * dy };
  const distance = distanceBetween(p, projected);
  const offset = (t - 0.5) * len;
  return { projected, t, distance, offsetFromCenter: offset, length: len };
}
export function polygonAreaMm2(pts: Point2D[]): number {
  if (pts.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    sum += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return Math.abs(sum) / 2;
}
export function polylineLengthMm(pts: Point2D[], closed = false): number {
  if (pts.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) total += distanceBetween(pts[i], pts[i + 1]);
  if (closed && pts.length > 2) total += distanceBetween(pts[pts.length - 1], pts[0]);
  return total;
}
export function polygonCentroid(pts: Point2D[]): Point2D {
  if (pts.length === 0) return { x: 0, y: 0 };
  const sum = pts.reduce((a, p) => ({ x: a.x + p.x, y: a.y + p.y }), { x: 0, y: 0 });
  return { x: sum.x / pts.length, y: sum.y / pts.length };
}
export interface BoundingBox { minX: number; minY: number; maxX: number; maxY: number; width: number; height: number; centerX: number; centerY: number; }
export function getObjectCorners(obj: PlanObject): Point2D[] {
  if (obj.type === "wall" && obj.arcSagittaMm) {
    const path = getWallArcPoints(obj);
    return path.flatMap((point, index) => {
      const a = path[Math.max(0, index - 1)], b = path[Math.min(path.length - 1, index + 1)];
      const span = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
      const dx = (a.y - b.y) / span * obj.depth / 2, dy = (b.x - a.x) / span * obj.depth / 2;
      return [{ x: point.x + dx, y: point.y + dy }, { x: point.x - dx, y: point.y - dy }];
    });
  }
  if (obj.type === "room" && obj.polygonPoints?.length) {
    return obj.polygonPoints.map((pt) => rotatePoint({ x: obj.x + pt.x, y: obj.y + pt.y }, obj.rotation, obj));
  }
  if (obj.type === "fence") {
    return obj.path.map(pt => rotatePoint({ x: obj.x + pt.x * obj.width * (obj.flippedX ? -1 : 1), y: obj.y + pt.y * obj.depth * (obj.flippedY ? -1 : 1) }, obj.rotation, obj));
  }
  if ((obj.type === "roof" || obj.type === "terrace") && obj.outline.length) {
    return obj.outline.map(pt => rotatePoint({ x: obj.x + pt.x * obj.width * (obj.flippedX ? -1 : 1), y: obj.y + pt.y * obj.depth * (obj.flippedY ? -1 : 1) }, obj.rotation, obj));
  }
  if ("points" in obj && Array.isArray(obj.points) && obj.points.length) {
    return obj.points.map(pt => rotatePoint({ x: obj.x + pt.x, y: obj.y + pt.y }, obj.rotation, { x: obj.x, y: obj.y }));
  }
  const halfW = obj.width / 2;
  const halfD = Math.max(obj.depth, 60) / 2;
  const o = { x: obj.x, y: obj.y };
  return [
    rotatePoint({ x: obj.x - halfW, y: obj.y - halfD }, obj.rotation, o),
    rotatePoint({ x: obj.x + halfW, y: obj.y - halfD }, obj.rotation, o),
    rotatePoint({ x: obj.x + halfW, y: obj.y + halfD }, obj.rotation, o),
    rotatePoint({ x: obj.x - halfW, y: obj.y + halfD }, obj.rotation, o),
  ];
}
export function getObjectBoundingBox(obj: PlanObject): BoundingBox {
  const corners = getObjectCorners(obj);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of corners) {
    if (c.x < minX) minX = c.x;
    if (c.y < minY) minY = c.y;
    if (c.x > maxX) maxX = c.x;
    if (c.y > maxY) maxY = c.y;
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY, centerX: (minX + maxX) / 2, centerY: (minY + maxY) / 2 };
}
export function getCombinedBoundingBox(objs: PlanObject[]): BoundingBox | null {
  if (!objs.length) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const obj of objs) {
    const b = getObjectBoundingBox(obj);
    if (b.minX < minX) minX = b.minX;
    if (b.minY < minY) minY = b.minY;
    if (b.maxX > maxX) maxX = b.maxX;
    if (b.maxY > maxY) maxY = b.maxY;
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY, centerX: (minX + maxX) / 2, centerY: (minY + maxY) / 2 };
}
