// lib/geometry/offsets.ts
// Simple offset utilities for lines and polygons.
import type { Vec2 } from "./vectors";
import type { Line } from "./lines";
import { sub, add, scale, normalize, perp } from "./vectors";
import type { Polygon } from "./polygons";

/** Offset an infinite line by a distance perpendicular to its direction. Positive distance offsets to the left side (CCW). */
export const offsetLine = (line: Line, distance: number): Line => {
  const dir = sub(line.end, line.start);
  const n = normalize(perp(dir)); // left‑hand normal
  const offset = scale(n, distance);
  return { start: add(line.start, offset), end: add(line.end, offset) };
};

/** Very naive polygon offset – expands/ contracts polygon by moving each vertex along its averaged edge normals.
 *  This is a placeholder; a robust implementation (e.g., using Minkowski sum) should replace it later.
 */
export const offsetPolygon = (poly: Polygon, distance: number): Polygon => {
  const n = poly.vertices.length;
  if (n < 3) return poly;
  const newVerts: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const prev = poly.vertices[(i - 1 + n) % n];
    const cur = poly.vertices[i];
    const next = poly.vertices[(i + 1) % n];
    // edge normals for adjacent edges
    const edge1 = sub(cur, prev);
    const edge2 = sub(next, cur);
    const n1 = normalize(perp(edge1));
    const n2 = normalize(perp(edge2));
    // average normals (simple approach) and offset
    const avg = normalize({ x: n1.x + n2.x, y: n1.y + n2.y });
    newVerts.push(add(cur, scale(avg, distance)));
  }
  return { vertices: newVerts };
};
