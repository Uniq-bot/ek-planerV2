import clipping from "polygon-clipping";
import { clipPolygon, openRing } from "./floorFit";
import { ExtrudeGeometry, Path, Shape } from "three";
import type { Point2D } from "@/types/objects";
import { signedPolygonArea } from "./floorOpening";
import { insetPolygon } from "./insetPolygon";

function worldToLocal(point: Point2D, x: number, y: number, rotation: number): Point2D {
  const dx = point.x - x;
  const dy = point.y - y;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos };
}

export function perimeterAfterInset(points: Point2D[], insetMm: number): Point2D[] {
  if (insetMm <= 0 || points.length < 3) return points;
  const inset = insetPolygon(points, insetMm);
  return inset.length >= 3 && inset.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))
    ? inset
    : points;
}

function appendHole(shape: Shape, points: Point2D[]) {
  if (points.length < 3) return;
  const clockwise = signedPolygonArea(points) < 0 ? points : [...points].reverse();
  const path = new Path();
  clockwise.forEach((point, index) => {
    const x = point.x / 1000;
    const y = point.y / 1000;
    if (index === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  });
  path.closePath();
  shape.holes.push(path);
}

export function createSlabShape({
  footprint,
  centerX,
  centerY,
  rotation,
  insetMm,
  openings,
}: {
  footprint: Point2D[];
  centerX: number;
  centerY: number;
  rotation: number;
  insetMm: number;
  openings: Point2D[][];
}): Shape {
  const shape = new Shape();
  const outer = perimeterAfterInset(footprint, insetMm);
  const localOuter = outer.map((point) => worldToLocal(point, centerX, centerY, rotation));
  const counterClockwise = signedPolygonArea(localOuter) > 0 ? localOuter : [...localOuter].reverse();
  counterClockwise.forEach((point, index) => {
    const x = point.x / 1000;
    const y = point.y / 1000;
    if (index === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();

  for (const opening of openings) {
    const localHole = opening.map((point) => worldToLocal(point, centerX, centerY, rotation));
    appendHole(shape, localHole);
  }
  return shape;
}

/** A finish touching the perimeter is a notch or a split, not an interior hole. */
export function createSlabShapes(options: Parameters<typeof createSlabShape>[0]): Shape[] {
  if (!options.openings.length) return [createSlabShape(options)];
  const outer = perimeterAfterInset(options.footprint, options.insetMm);
  const pieces = clipping.difference(clipPolygon(outer), ...options.openings.map(clipPolygon));
  return pieces.map(([boundary, ...holes]) => createSlabShape({
    ...options,
    insetMm: 0,
    footprint: openRing(boundary),
    openings: holes.map(openRing),
  }));
}

export function createSlabPrismGeometry(shape: Shape | Shape[], thicknessMm: number): ExtrudeGeometry {
  return new ExtrudeGeometry(shape, {
    depth: Math.max(1, thicknessMm) / 1000,
    bevelEnabled: false,
    curveSegments: 1,
    steps: 1,
  });
}
