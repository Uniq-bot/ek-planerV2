// lib/geometry/intersections.ts
// Intersection utilities for lines and segments.
import type { Vec2 } from "./vectors";
import { sub, dot, cross } from "./vectors";
import type { Line } from "./lines";

/**
 * Compute intersection point of two infinite lines (if not parallel).
 * Returns null if lines are parallel (including coincident).
 */
export const intersectLines = (l1: Line, l2: Line): Vec2 | null => {
  const p = l1.start;
  const r = sub(l1.end, l1.start);
  const q = l2.start;
  const s = sub(l2.end, l2.start);
  const rxs = cross(r, s);
  if (Math.abs(rxs) < 1e-12) return null; // parallel
  const t = cross(sub(q, p), s) / rxs;
  return { x: p.x + t * r.x, y: p.y + t * r.y };
};

/**
 * Compute intersection point of two line segments, if they intersect.
 * Returns null if they do not intersect (including colinear non‑overlapping).
 */
export const intersectSegments = (l1: Line, l2: Line): Vec2 | null => {
  const p = l1.start;
  const r = sub(l1.end, l1.start);
  const q = l2.start;
  const s = sub(l2.end, l2.start);
  const rxs = cross(r, s);
  const q_p = sub(q, p);
  const q_pxr = cross(q_p, r);
  if (Math.abs(rxs) < 1e-12) {
    // Colinear or parallel
    if (Math.abs(q_pxr) < 1e-12) {
      // Colinear – check for overlap
      const t0 = dot(q_p, r) / dot(r, r);
      const t1 = t0 + dot(s, r) / dot(r, r);
      const [minT, maxT] = [Math.min(t0, t1), Math.max(t0, t1)];
      if (maxT < 0 || minT > 1) return null; // no overlap
      // Return midpoint of overlapping interval as representative
      const tMid = Math.max(0, minT) + (Math.min(1, maxT) - Math.max(0, minT)) / 2;
      return { x: p.x + tMid * r.x, y: p.y + tMid * r.y };
    }
    return null; // parallel non‑colinear
  }
  const t = cross(q_p, s) / rxs;
  const u = cross(q_p, r) / rxs;
  if (t >= -1e-9 && t <= 1 + 1e-9 && u >= -1e-9 && u <= 1 + 1e-9) {
    return { x: p.x + t * r.x, y: p.y + t * r.y };
  }
  return null;
};
