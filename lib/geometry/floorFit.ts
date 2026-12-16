import clipping, { type Polygon, type Ring } from "polygon-clipping";
import type { Point2D, RoomObject } from "@/types/objects";
import type { DetectedWallLoop } from "./wallJoins";
import { isSimplePolygon, pointInPolygon, polygonsOverlap, roomFootprint, signedPolygonArea } from "./floorOpening";

type Boundary = Pick<DetectedWallLoop, "innerPolygon" | "centerlinePolygon">;

// Ignore only numerical slivers from converting between world and room coordinates.
const AREA_EPS = 0.001;

export function clipPolygon(points: Point2D[]): Polygon {
  return [points.map(({ x, y }) => [x, y])];
}

export function openRing(ring: Ring): Point2D[] {
  return ring.slice(0, -1).map(([x, y]) => ({ x, y }));
}

/** Floor finishes can share a wall face. Slab openings still require strict clearance. */
export function floorFitsInside(inner: Point2D[], outer: Point2D[]): boolean {
  if (inner.length < 3 || outer.length < 3) return false;
  // Reject unrelated rooms before paying for a polygon operation.
  const first = inner[0];
  if (outer.every(p => p.x < first.x - 1e-6) || outer.every(p => p.x > first.x + 1e-6) ||
      outer.every(p => p.y < first.y - 1e-6) || outer.every(p => p.y > first.y + 1e-6)) return false;
  try {
    return clipping.difference(clipPolygon(inner), clipPolygon(outer))
      .every(([ring]) => Math.abs(signedPolygonArea(openRing(ring))) < AREA_EPS);
  } catch {
    return false;
  }
}

export function isSmallerFinish(inner: Point2D[], outer: Point2D[]): boolean {
  return Math.abs(signedPolygonArea(inner)) + AREA_EPS < Math.abs(signedPolygonArea(outer)) &&
    floorFitsInside(inner, outer);
}

export function floorBoxPoints(start: Point2D, end: Point2D): Point2D[] {
  // Preserve the first click even when dragging up or left.
  return [start, { x: end.x, y: start.y }, end, { x: start.x, y: end.y }];
}

/** Pick one connected floor patch, preferring the room where drawing began. */
export function fitFloorToWalls(points: Point2D[], loops: Boundary[]): Point2D[] | null {
  if (!isSimplePolygon(points)) return null;
  if (!loops.length) return points;
  const start = points[0];
  const draft = clipPolygon(points);
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const left = Math.min(...xs), right = Math.max(...xs);
  const top = Math.min(...ys), bottom = Math.max(...ys);
  let best: { points: Point2D[]; priority: number; area: number } | undefined;
  for (const { innerPolygon, centerlinePolygon } of loops) {
    if (innerPolygon.every(p => p.x <= left) || innerPolygon.every(p => p.x >= right) ||
        innerPolygon.every(p => p.y <= top) || innerPolygon.every(p => p.y >= bottom)) continue;
    const startsInRoom = pointInPolygon(start, centerlinePolygon);
    try {
      for (const [ring, ...holes] of clipping.intersection(draft, clipPolygon(innerPolygon))) {
        const patch = openRing(ring);
        const area = Math.abs(signedPolygonArea(patch));
        if (area < AREA_EPS) continue;
        if (holes.length || !isSimplePolygon(patch)) return null;
        const priority = pointInPolygon(start, patch) ? 2 : startsInRoom ? 1 : 0;
        if (!best || priority > best.priority || (priority === best.priority && area > best.area)) {
          best = { points: patch, priority, area };
        }
      }
    } catch {
      // Never commit the untrimmed draft when a boundary cannot be resolved.
      return null;
    }
  }
  // Outside closed rooms, keep free-standing slabs and outdoor finishes possible.
  if (!best || Math.abs(signedPolygonArea(points)) - best.area < AREA_EPS) return points;
  return best.points;
}

interface FloorLoopFootprint {
  id: string;
  points: Point2D[];
}

/** Called after clipping. A generated loop can host a finish, but never blocks a drawn floor. */
export function resolveFloorRegionParent(
  points: Point2D[],
  visibleRooms: RoomObject[],
  roomOutlines: ReadonlyMap<string, Point2D[]>,
  loops: FloorLoopFootprint[],
  inheritedSlabs: FloorLoopFootprint[] = []
): { parentId?: string; parentRoom?: RoomObject; overlapsExistingSurface: boolean } {
  const surfaces = visibleRooms.filter(room => room.floorSurfaceEnabled);
  const footprint = (room: RoomObject) => roomFootprint({
    ...room, polygonPoints: roomOutlines.get(room.id) ?? room.polygonPoints,
  });
  const roomParents = surfaces
    .filter((room) => isSmallerFinish(points, footprint(room)))
    .sort((a, b) => Math.abs(signedPolygonArea(footprint(a))) - Math.abs(signedPolygonArea(footprint(b))));
  const parentRoom = roomParents[0];
  const loopParents = loops
    .filter((loop) => isSmallerFinish(points, loop.points))
    .sort((a, b) => Math.abs(signedPolygonArea(a.points)) - Math.abs(signedPolygonArea(b.points)));
  const parentLoop = loopParents[0];

  // Every containing room is an ancestor, including nested finishes from older files.
  const overlapsRoom = surfaces.some(room => {
    if (roomParents.includes(room)) return false;
    const existing = footprint(room);
    return polygonsOverlap(points, existing) || floorFitsInside(points, existing);
  });
  const overlapsInheritedSlab = inheritedSlabs.some((slab) =>
    polygonsOverlap(points, slab.points) &&
    !floorFitsInside(points, slab.points) &&
    !floorFitsInside(slab.points, points)
  );

  return {
    parentId: parentRoom?.id ?? parentLoop?.id,
    parentRoom,
    overlapsExistingSurface: overlapsRoom || overlapsInheritedSlab,
  };
}
