import type { Point2D, RoomObject } from "@/types/objects";
import { floorFitsInside } from "./floorFit";
import { isSimplePolygon, polygonsOverlap, roomFootprint, signedPolygonArea } from "./floorOpening";
import { distanceBetween, midpoint, rotatePoint } from "./math";
import { mmRound } from "./precision";
import { sampleArcBetween } from "./wallArc";

type FloorCurve = NonNullable<RoomObject["floorCurve"]>;
type FloorCurvePatch = Pick<RoomObject, "x" | "y" | "width" | "depth" | "polygonPoints" | "floorCurve">;

export function getFloorCurve(room: RoomObject): FloorCurve {
  if (room.floorCurve) return room.floorCurve;
  const vertices = room.polygonPoints ?? [
    { x: -room.width / 2, y: -room.depth / 2 },
    { x: room.width / 2, y: -room.depth / 2 },
    { x: room.width / 2, y: room.depth / 2 },
    { x: -room.width / 2, y: room.depth / 2 },
  ];
  return { vertices, edgeSagittasMm: vertices.map(() => 0) };
}

export function roomPointToWorld(room: Pick<RoomObject, "x" | "y" | "rotation">, point: Point2D): Point2D {
  const rotated = rotatePoint(point, room.rotation);
  return { x: room.x + rotated.x, y: room.y + rotated.y };
}

export function worldPointToRoom(room: Pick<RoomObject, "x" | "y" | "rotation">, point: Point2D): Point2D {
  return rotatePoint({ x: point.x - room.x, y: point.y - room.y }, -room.rotation);
}

function getEdge(start: Point2D, end: Point2D) {
  const length = distanceBetween(start, end);
  return {
    length,
    midpoint: midpoint(start, end),
    normal: length > 0 ? { x: -(end.y - start.y) / length, y: (end.x - start.x) / length } : { x: 0, y: 0 },
  };
}

export function getFloorEdgeHandles(room: RoomObject): Point2D[] {
  const { vertices, edgeSagittasMm } = getFloorCurve(room);
  return vertices.map((start, i) => {
    const edge = getEdge(start, vertices[(i + 1) % vertices.length]);
    const sagitta = edgeSagittasMm[i] ?? 0;
    return roomPointToWorld(room, {
      x: edge.midpoint.x + sagitta * edge.normal.x,
      y: edge.midpoint.y + sagitta * edge.normal.y,
    });
  });
}

export function floorEdgeSagitta(room: RoomObject, index: number, point: Point2D, straightToleranceMm = 0): number {
  const { vertices } = getFloorCurve(room);
  const edge = getEdge(vertices[index], vertices[(index + 1) % vertices.length]);
  const local = worldPointToRoom(room, point);
  const sagitta = (local.x - edge.midpoint.x) * edge.normal.x + (local.y - edge.midpoint.y) * edge.normal.y;
  return Math.abs(sagitta) <= straightToleranceMm
    ? 0 : mmRound(Math.max(-edge.length / 2, Math.min(edge.length / 2, sagitta)));
}

/** Preserve the actual vertices so sampled curves do not sprout new handles after reopening. */
export function reshapeFloorEdge(room: RoomObject, index: number, sagitta: number): FloorCurvePatch | null {
  const floorCurve = getFloorCurve(room);
  const edgeSagittasMm = floorCurve.vertices.map((_, i) => i === index ? sagitta : floorCurve.edgeSagittasMm[i] ?? 0);
  const polygon = floorCurve.vertices.flatMap((start, i) =>
    sampleArcBetween(start, floorCurve.vertices[(i + 1) % floorCurve.vertices.length], edgeSagittasMm[i]).slice(0, -1)
  );
  const area = signedPolygonArea(polygon);
  if (Math.abs(area) < 40_000 || !isSimplePolygon(polygon) ||
    Math.sign(area) !== Math.sign(signedPolygonArea(floorCurve.vertices))) return null;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const { x, y } of polygon) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  const center = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
  const recenter = (pt: Point2D) => ({ x: pt.x - center.x, y: pt.y - center.y });
  return {
    ...roomPointToWorld(room, center),
    width: maxX - minX, depth: maxY - minY,
    polygonPoints: polygon.map(recenter),
    floorCurve: { vertices: floorCurve.vertices.map(recenter), edgeSagittasMm },
  };
}

export function validateFloorCurveLayout(
  room: RoomObject,
  next: RoomObject,
  otherSurfaces: RoomObject[],
  slabBoundaries: Array<{ id: string; points: Point2D[] }>
): string | null {
  const before = roomFootprint(room);
  const after = roomFootprint(next);
  for (const surface of [...otherSurfaces.map((surface) => ({
    id: surface.id, points: roomFootprint(surface), parentId: surface.floorRegionParentId,
  })), ...slabBoundaries]) {
    if (surface.id === room.id) continue;
    const points = surface.points;
    if (surface.id === room.floorRegionParentId && !floorFitsInside(after, points)) {
      return "Keep the finish curve inside its parent floor.";
    }
    if ("parentId" in surface && surface.parentId === room.id && !floorFitsInside(points, after)) {
      return "Keep the floor underneath its finish regions.";
    }
    if (!polygonsOverlap(after, points)) continue;
    const wasInside = floorFitsInside(before, points);
    const remainsInside = wasInside && floorFitsInside(after, points);
    const remainsOutside = !wasInside && floorFitsInside(points, before) && floorFitsInside(points, after);
    if (!remainsInside && !remainsOutside) return "The curved floor would overlap another floor surface.";
  }
  return null;
}
