// lib/geometry/points.ts
// Point utilities built on Vec2.
import type { Vec2 } from "./vectors";
import { add, sub, scale } from "./vectors";

/** Create a new point */
export const createPoint = (x: number, y: number): Vec2 => ({ x, y });

/** Distance between two points */
export const distance = (a: Vec2, b: Vec2): number => {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
};

/** Translate a point by a vector */
export const translate = (p: Vec2, v: Vec2): Vec2 => add(p, v);

/** Rotate a point around origin (0,0) by angle in radians */
export const rotate = (p: Vec2, angleRad: number): Vec2 => {
  const cos = Math.cos(angleRad);
  const sin = Math.sin(angleRad);
  return { x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos };
};

/** Rotate a point around a centre point */
export const rotateAround = (p: Vec2, centre: Vec2, angleRad: number): Vec2 => {
  const translated = sub(p, centre);
  const rotated = rotate(translated, angleRad);
  return add(rotated, centre);
};
