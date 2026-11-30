// lib/geometry/vectors.ts
// Basic vector operations for 2‑D geometry used in EK Planner.

/** 2‑D vector */
export type Vec2 = {
  x: number;
  y: number;
};

/** Add two vectors */
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y });

/** Subtract vector b from a */
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });

/** Multiply vector by scalar */
export const scale = (v: Vec2, s: number): Vec2 => ({ x: v.x * s, y: v.y * s });

/** Dot product */
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y;

/** Cross product (scalar z‑component) */
export const cross = (a: Vec2, b: Vec2): number => a.x * b.y - a.y * b.x;

/** Length (magnitude) */
export const length = (v: Vec2): number => Math.hypot(v.x, v.y);

/** Normalize – returns zero vector if length is 0 */
export const normalize = (v: Vec2): Vec2 => {
  const len = length(v);
  return len === 0 ? { x: 0, y: 0 } : { x: v.x / len, y: v.y / len };
};

/** Perpendicular (rotated 90° CCW) */
export const perp = (v: Vec2): Vec2 => ({ x: -v.y, y: v.x });
