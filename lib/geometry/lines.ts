// lib/geometry/lines.ts
// Line and segment utilities built on Vec2.
import type { Vec2 } from "./vectors";
import { sub, add, scale, dot, length, normalize } from "./vectors";
import { GEOM_EPS } from "./precision";

/** Line represented by two points (start, end). */
export type Line = {
  start: Vec2;
  end: Vec2;
};

/** Direction vector from start to end */
export const direction = (line: Line): Vec2 => sub(line.end, line.start);

/** Length of the line (distance between endpoints) */
export const lineLength = (line: Line): number => length(direction(line));

/** Unit direction (normalized) */
export const unitDirection = (line: Line): Vec2 => normalize(direction(line));

/** Parametric point at t ∈ [0,1] along the line */
export const pointAt = (line: Line, t: number): Vec2 =>
  add(line.start, scale(direction(line), t));

/** Project a point onto the infinite line, returning the nearest point on the line */
export const projectPointOntoLine = (line: Line, p: Vec2): Vec2 => {
  const dir = direction(line);
  const lenSq = dot(dir, dir);
  if (lenSq === 0) return line.start; // degenerate line
  const t = dot(sub(p, line.start), dir) / lenSq;
  return add(line.start, scale(dir, t));
};

/** Check if a point lies on the line segment (including endpoints) within a tolerance */
export const isPointOnSegment = (line: Line, p: Vec2, tolerance = GEOM_EPS): boolean => {
  const proj = projectPointOntoLine(line, p);
  const distToLine = Math.hypot(p.x - proj.x, p.y - proj.y);
  if (distToLine > tolerance) return false;
  // ensure projection lies between start and end
  const dot1 = dot(sub(proj, line.start), sub(line.end, line.start));
  const dot2 = dot(sub(proj, line.end), sub(line.start, line.end));
  return dot1 >= -tolerance && dot2 >= -tolerance;
};
