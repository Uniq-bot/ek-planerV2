import type { Point2D } from "@/types/objects";

function cross(a: Point2D, b: Point2D): number {
  return a.x * b.y - a.y * b.x;
}

function signedArea(points: Point2D[]): number {
  return points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length];
    return sum + point.x * next.y - next.x * point.y;
  }, 0) / 2;
}

function segmentsCross(a: Point2D, b: Point2D, c: Point2D, d: Point2D): boolean {
  const abC = cross({ x: b.x - a.x, y: b.y - a.y }, { x: c.x - a.x, y: c.y - a.y });
  const abD = cross({ x: b.x - a.x, y: b.y - a.y }, { x: d.x - a.x, y: d.y - a.y });
  const cdA = cross({ x: d.x - c.x, y: d.y - c.y }, { x: a.x - c.x, y: a.y - c.y });
  const cdB = cross({ x: d.x - c.x, y: d.y - c.y }, { x: b.x - c.x, y: b.y - c.y });
  return abC * abD < -1e-6 && cdA * cdB < -1e-6;
}

function hasSelfIntersection(points: Point2D[]): boolean {
  for (let first = 0; first < points.length; first++) {
    const firstNext = (first + 1) % points.length;
    for (let second = first + 1; second < points.length; second++) {
      const secondNext = (second + 1) % points.length;
      if (first === second || firstNext === second || secondNext === first) continue;
      if (segmentsCross(points[first], points[firstNext], points[second], points[secondNext])) return true;
    }
  }
  return false;
}

/** Offsets a simple polygon. Positive distances inset; negative distances expand. */
export function offsetPolygon(points: Point2D[], offsetMm: number): Point2D[] {
  if (points.length < 3 || !Number.isFinite(offsetMm) || Math.abs(offsetMm) <= 0) {
    return points.map((point) => ({ ...point }));
  }

  const area = signedArea(points);
  if (!Number.isFinite(area) || Math.abs(area) < 1) return points.map((point) => ({ ...point }));
  const orientation = area > 0 ? 1 : -1;
  const edgeDirections = points.map((point, index) => {
    const next = points[(index + 1) % points.length];
    const dx = next.x - point.x;
    const dy = next.y - point.y;
    const length = Math.hypot(dx, dy);
    if (length < 1e-6) return { x: 0, y: 0, nx: 0, ny: 0 };
    return {
      x: dx / length,
      y: dy / length,
      nx: -dy / length * orientation,
      ny: dx / length * orientation,
    };
  });
  if (edgeDirections.some((edge) => edge.x === 0 && edge.y === 0)) {
    return points.map((point) => ({ ...point }));
  }

  const inset = points.map((point, index) => {
    const previousIndex = (index + points.length - 1) % points.length;
    const previous = edgeDirections[previousIndex];
    const current = edgeDirections[index];
    const previousStart = {
      x: point.x + previous.nx * offsetMm,
      y: point.y + previous.ny * offsetMm,
    };
    const currentStart = {
      x: point.x + current.nx * offsetMm,
      y: point.y + current.ny * offsetMm,
    };
    const denominator = cross(previous, current);
    if (Math.abs(denominator) < 1e-6) {
      const nx = previous.nx + current.nx;
      const ny = previous.ny + current.ny;
      const length = Math.hypot(nx, ny) || 1;
      return { x: point.x + (nx / length) * offsetMm, y: point.y + (ny / length) * offsetMm };
    }
    const delta = { x: currentStart.x - previousStart.x, y: currentStart.y - previousStart.y };
    const distanceAlongPrevious = cross(delta, current) / denominator;
    const intersection = {
      x: previousStart.x + previous.x * distanceAlongPrevious,
      y: previousStart.y + previous.y * distanceAlongPrevious,
    };
    const maxMiter = Math.abs(offsetMm) * 8;
    const miterLength = Math.hypot(intersection.x - point.x, intersection.y - point.y);
    if (!Number.isFinite(miterLength) || miterLength > maxMiter) {
      const nx = previous.nx + current.nx;
      const ny = previous.ny + current.ny;
      const length = Math.hypot(nx, ny) || 1;
      return { x: point.x + (nx / length) * offsetMm, y: point.y + (ny / length) * offsetMm };
    }
    return intersection;
  });

  const insetArea = signedArea(inset);
  const movedInWrongDirection = offsetMm > 0
    ? Math.abs(insetArea) >= Math.abs(area)
    : Math.abs(insetArea) <= Math.abs(area);
  if (!Number.isFinite(insetArea) || insetArea * area <= 0 || movedInWrongDirection || hasSelfIntersection(inset)) {
    return points.map((point) => ({ ...point }));
  }
  return inset;
}

/** Offsets a simple polygon inward in millimetres, falling back when the inset collapses. */
export function insetPolygon(points: Point2D[], insetMm: number): Point2D[] {
  return offsetPolygon(points, Math.max(0, insetMm));
}

export function perimeterAfterInset(points: Point2D[], insetMm: number): Point2D[] {
  if (insetMm <= 0 || points.length < 3) return points;
  const inset = insetPolygon(points, insetMm);
  return inset.length >= 3 && inset.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))
    ? inset
    : points;
}
