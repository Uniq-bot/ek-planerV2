// lib/geometry/polygons.ts
// Polygon utilities built on Vec2.
import { GEOM_EPS } from "./precision";
import type { Vec2 } from "./vectors";
import { cross } from "./vectors";

/** Simple polygon defined by an ordered list of vertices (must be non‑self‑intersecting for area). */
export type Polygon = {
  vertices: Vec2[]; // clockwise or counter‑clockwise order
};

/** Compute signed area – positive for CCW, negative for CW. */
export const signedArea = (poly: Polygon): number => {
  const { vertices } = poly;
  let sum = 0;
  const n = vertices.length;
  for (let i = 0; i < n; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % n];
    sum += a.x * b.y - a.y * b.x;
  }
  return sum / 2;
};

/** Absolute area */
export const area = (poly: Polygon): number => Math.abs(signedArea(poly));

/** Perimeter (sum of edge lengths) */
export const perimeter = (poly: Polygon): number => {
  const { vertices } = poly;
  let total = 0;
  const n = vertices.length;
  for (let i = 0; i < n; i++) {
    const a = vertices[i];
    const b = vertices[(i + 1) % n];
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    total += Math.hypot(dx, dy);
  }
  return total;
};

/** Ray‑casting point‑in‑polygon test (includes edge as inside). */
export const containsPoint = (poly: Polygon, point: Vec2): boolean => {
  const { vertices } = poly;
  const n = vertices.length;
  let inside = false;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const vi = vertices[i];
    const vj = vertices[j];
    // Check if point is on edge (within tolerance)
    const minX = Math.min(vi.x, vj.x);
    const maxX = Math.max(vi.x, vj.x);
    const minY = Math.min(vi.y, vj.y);
    const maxY = Math.max(vi.y, vj.y);
    const crossVal = cross({ x: point.x - vi.x, y: point.y - vi.y }, { x: vj.x - vi.x, y: vj.y - vi.y });
    if (Math.abs(crossVal) < GEOM_EPS && point.x >= minX - GEOM_EPS && point.x <= maxX + GEOM_EPS && point.y >= minY - GEOM_EPS && point.y <= maxY + GEOM_EPS) {
      return true; // on edge
    }
    const intersect = ((vi.y > point.y) !== (vj.y > point.y)) &&
      (point.x < ((vj.x - vi.x) * (point.y - vi.y)) / (vj.y - vi.y) + vi.x);
    if (intersect) inside = !inside;
  }
  return inside;
};

/** Simple AABB overlap check for quick rejection */
const aabb = (poly: Polygon) => {
  const xs = poly.vertices.map(v => v.x);
  const ys = poly.vertices.map(v => v.y);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
};

/** Check if two polygons overlap (rough implementation using SAT for convex polygons). */
export const overlap = (p1: Polygon, p2: Polygon): boolean => {
  // Fast AABB reject
  const a1 = aabb(p1);
  const a2 = aabb(p2);
  if (a1.maxX < a2.minX || a1.minX > a2.maxX || a1.maxY < a2.minY || a1.minY > a2.maxY) return false;

  const axes: Vec2[] = [];
  const addAxes = (poly: Polygon) => {
    const n = poly.vertices.length;
    for (let i = 0; i < n; i++) {
      const cur = poly.vertices[i];
      const nxt = poly.vertices[(i + 1) % n];
      const edge = { x: nxt.x - cur.x, y: nxt.y - cur.y };
      // perpendicular axis (normal)
      axes.push({ x: -edge.y, y: edge.x });
    }
  };
  addAxes(p1);
  addAxes(p2);

  const project = (poly: Polygon, axis: Vec2) => {
    const norm = Math.hypot(axis.x, axis.y);
    const ax = { x: axis.x / norm, y: axis.y / norm };
    const dots = poly.vertices.map(v => v.x * ax.x + v.y * ax.y);
    return { min: Math.min(...dots), max: Math.max(...dots) };
  };

  for (const axis of axes) {
    const proj1 = project(p1, axis);
    const proj2 = project(p2, axis);
    if (proj1.max < proj2.min - GEOM_EPS || proj2.max < proj1.min - GEOM_EPS) return false; // gap
  }
  return true; // no separating axis
};
