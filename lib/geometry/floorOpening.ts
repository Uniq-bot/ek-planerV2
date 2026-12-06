import type { FloorOpeningObject, Point2D, RoomObject } from "@/types/objects";

const EPSILON = 1e-6;

export function signedPolygonArea(points: Point2D[]): number {
  return points.reduce((area, point, index) => {
    const next = points[(index + 1) % points.length];
    return area + point.x * next.y - next.x * point.y;
  }, 0) / 2;
}

export function rectanglePolygon(
  x: number,
  y: number,
  width: number,
  depth: number,
  rotationDeg = 0
): Point2D[] {
  const radians = rotationDeg * Math.PI / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return [
    [-width / 2, -depth / 2],
    [width / 2, -depth / 2],
    [width / 2, depth / 2],
    [-width / 2, depth / 2],
  ].map(([localX, localY]) => ({
    x: x + localX * cos - localY * sin,
    y: y + localX * sin + localY * cos,
  }));
}

/** Converts a room's local polygon (or rectangle) into world plan coordinates. */
export function roomFootprint(room: Pick<RoomObject, "x" | "y" | "width" | "depth" | "rotation" | "polygonPoints">): Point2D[] {
  const radians = room.rotation * Math.PI / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const localPoints = room.polygonPoints ?? [
    { x: -room.width / 2, y: -room.depth / 2 },
    { x: room.width / 2, y: -room.depth / 2 },
    { x: room.width / 2, y: room.depth / 2 },
    { x: -room.width / 2, y: room.depth / 2 },
  ];
  return localPoints.map((point) => ({
    x: room.x + point.x * cos - point.y * sin,
    y: room.y + point.x * sin + point.y * cos,
  }));
}

export function floorOpeningPolygon(opening: FloorOpeningObject): Point2D[] {
  if (
    opening.shape !== "polygon" ||
    !opening.polygonPoints ||
    opening.polygonPoints.length < 3
  ) {
    return rectanglePolygon(opening.x, opening.y, opening.width, opening.depth, opening.rotation);
  }

  const radians = opening.rotation * Math.PI / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return opening.polygonPoints.map((point) => ({
    x: opening.x + point.x * cos - point.y * sin,
    y: opening.y + point.x * sin + point.y * cos,
  }));
}

function pointOnSegment(point: Point2D, a: Point2D, b: Point2D): boolean {
  const cross = (point.x - a.x) * (b.y - a.y) - (point.y - a.y) * (b.x - a.x);
  if (Math.abs(cross) > EPSILON) return false;
  const dot = (point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y);
  if (dot < -EPSILON) return false;
  const lengthSq = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  return dot <= lengthSq + EPSILON;
}

export function pointInPolygon(point: Point2D, polygon: Point2D[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (pointOnSegment(point, a, b)) return true;
    const crosses = (a.y > point.y) !== (b.y > point.y) &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x;
    if (crosses) inside = !inside;
  }
  return inside;
}

function pointStrictlyInPolygon(point: Point2D, polygon: Point2D[]): boolean {
  if (polygon.some((vertex, index) => pointOnSegment(
    point,
    vertex,
    polygon[(index + 1) % polygon.length]
  ))) return false;
  return pointInPolygon(point, polygon);
}

function orientation(a: Point2D, b: Point2D, c: Point2D): number {
  const value = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  if (Math.abs(value) <= EPSILON) return 0;
  return value > 0 ? 1 : -1;
}

function segmentsIntersect(a: Point2D, b: Point2D, c: Point2D, d: Point2D): boolean {
  const o1 = orientation(a, b, c);
  const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a);
  const o4 = orientation(c, d, b);
  if (segmentsProperlyIntersect(a, b, c, d)) return true;
  return (o1 === 0 && pointOnSegment(c, a, b)) ||
    (o2 === 0 && pointOnSegment(d, a, b)) ||
    (o3 === 0 && pointOnSegment(a, c, d)) ||
    (o4 === 0 && pointOnSegment(b, c, d));
}

function segmentsProperlyIntersect(a: Point2D, b: Point2D, c: Point2D, d: Point2D): boolean {
  const o1 = orientation(a, b, c);
  const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a);
  const o4 = orientation(c, d, b);
  return o1 !== 0 && o2 !== 0 && o3 !== 0 && o4 !== 0 && o1 !== o2 && o3 !== o4;
}

export function isSimplePolygon(points: Point2D[]): boolean {
  if (points.length < 3 || !points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))) {
    return false;
  }
  if (Math.abs(signedPolygonArea(points)) <= EPSILON) return false;
  for (let first = 0; first < points.length; first += 1) {
    const firstNext = (first + 1) % points.length;
    if (Math.hypot(
      points[firstNext].x - points[first].x,
      points[firstNext].y - points[first].y
    ) <= EPSILON) return false;
    for (let second = first + 1; second < points.length; second += 1) {
      const secondNext = (second + 1) % points.length;
      if (firstNext === second || secondNext === first) continue;
      if (segmentsIntersect(points[first], points[firstNext], points[second], points[secondNext])) {
        return false;
      }
    }
  }
  return true;
}

/** Detects positive-area overlap while allowing polygons to share an edge. */
export function polygonsOverlap(a: Point2D[], b: Point2D[]): boolean {
  if (a.length < 3 || b.length < 3) return false;
  if (a.some((point) => pointStrictlyInPolygon(point, b)) ||
    b.some((point) => pointStrictlyInPolygon(point, a))) return true;
  for (let ai = 0; ai < a.length; ai += 1) {
    const aNext = a[(ai + 1) % a.length];
    const aMidpoint = { x: (a[ai].x + aNext.x) / 2, y: (a[ai].y + aNext.y) / 2 };
    if (pointStrictlyInPolygon(aMidpoint, b)) return true;
    for (let bi = 0; bi < b.length; bi += 1) {
      const bNext = b[(bi + 1) % b.length];
      const bMidpoint = { x: (b[bi].x + bNext.x) / 2, y: (b[bi].y + bNext.y) / 2 };
      if (pointStrictlyInPolygon(bMidpoint, a) ||
        segmentsProperlyIntersect(a[ai], aNext, b[bi], bNext)) {
        return true;
      }
    }
  }
  return false;
}

/** True only when an opening is fully inside the slab perimeter, without touching its edge. */
export function isPolygonContained(inner: Point2D[], outer: Point2D[]): boolean {
  if (!isSimplePolygon(inner) || !isSimplePolygon(outer)) {
    return false;
  }
  if (!inner.every((point) => pointInPolygon(point, outer))) return false;

  for (let innerIndex = 0; innerIndex < inner.length; innerIndex += 1) {
    const a = inner[innerIndex];
    const b = inner[(innerIndex + 1) % inner.length];
    for (let outerIndex = 0; outerIndex < outer.length; outerIndex += 1) {
      const c = outer[outerIndex];
      const d = outer[(outerIndex + 1) % outer.length];
      if (segmentsIntersect(a, b, c, d)) return false;
    }
  }

  return true;
}
