import { isOpeningObject, isRoomObject, isWallObject, type PlanObject, type Point2D, type RoomObject, type WallObject } from "@/types/objects";
import type { ProjectData } from "@/types/project";
import type { ObjectUpdateEntry } from "@/lib/commands/historyCommands";
import { isSimplePolygon, roomFootprint, signedPolygonArea } from "./floorOpening";
import { distanceBetween, polygonAreaMm2, rotatePoint } from "./math";
import { assignWallLoopFootprints } from "./roomWallLoops";
import { getWallEndpoints, syncWallGeometryFields, wallGeometryFromEndpoints, computeOpeningWorldPose } from "./wall";
import { getWallArcLength, wallArcLengthFromOffset } from "./wallArc";
import { computeWallTopology, EXACT_WALL_ENDPOINT_TOLERANCE_MM, type DetectedWallLoop } from "./wallJoins";
import { wallOverlapError } from "./wallOverlap";

export type RoomTarget = { roomId: string } | { loopId: string };
export type RoomResize = {
  width?: number;
  depth?: number;
  areaMm2?: number;
  adjust?: "both" | "width" | "depth";
  fromLeft?: boolean;
  fromTop?: boolean;
};

function bounds(points: Point2D[]) {
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  const left = Math.min(...xs), top = Math.min(...ys);
  const width = Math.max(...xs) - left, depth = Math.max(...ys) - top;
  return { left, top, width, depth, x: left + width / 2, y: top + depth / 2 };
}

export function roomFrame(points: Point2D[]) {
  return { ...bounds(points), points, areaMm2: polygonAreaMm2(points) };
}

export type RoomFrame = ReturnType<typeof roomFrame>;

export function roomSizeGoal(frame: RoomFrame, change: RoomResize, measured = frame) {
  if (change.areaMm2 === undefined) return { width: change.width ?? frame.width, depth: change.depth ?? frame.depth };
  // The fraction of the bounding box occupied by an irregular room can change
  // with wall thickness. Keep the original aspect ratio (or fixed dimension).
  const fraction = measured.areaMm2 / (measured.width * measured.depth);
  const ratio = change.areaMm2 / (fraction * frame.width * frame.depth);
  const scale = change.adjust === "width" || change.adjust === "depth" ? ratio : Math.sqrt(ratio);
  return {
    width: frame.width * (change.adjust === "depth" ? 1 : scale),
    depth: frame.depth * (change.adjust === "width" ? 1 : scale),
  };
}

/** Scale an outline about the opposite edge. A continuous wall can extend past
 * the room, so its far ends keep their distance along the adjoining rooms. */
export function roomStretch(frame: ReturnType<typeof bounds>, dx: number, dy: number, change: RoomResize) {
  const anchorX = change.fromLeft ? frame.left + frame.width : frame.left;
  const anchorY = change.fromTop ? frame.top + frame.depth : frame.top;
  return (p: Point2D): Point2D => ({
    x: p.x + (Math.abs(p.x - frame.x) > frame.width / 2 + 0.01 ? 0 : (p.x - anchorX) * dx / frame.width),
    y: p.y + (Math.abs(p.y - frame.y) > frame.depth / 2 + 0.01 ? 0 : (p.y - anchorY) * dy / frame.depth),
  });
}

function roomUpdate(room: RoomObject, polygon: Point2D[]): ObjectUpdateEntry {
  const local = polygon.map(p => rotatePoint(p, -room.rotation));
  const { x, y, width, depth } = bounds(local);
  const center = rotatePoint({ x, y }, room.rotation);
  const rectangle = !room.polygonPoints && Math.abs(polygonAreaMm2(local) - width * depth) < 1;
  const polygonPoints = rectangle ? undefined : local.map(p => ({ x: p.x - x, y: p.y - y }));
  return {
    id: room.id,
    before: { x: room.x, y: room.y, width: room.width, depth: room.depth, polygonPoints: room.polygonPoints },
    after: { ...center, width, depth, polygonPoints },
  };
}

export function roomResizeContext(project: ProjectData, target: RoomTarget) {
  const objects = project.objects.filter(o => (o.floorId ?? project.activeFloorId) === project.activeFloorId);
  const walls = objects.filter(isWallObject);
  const rooms = objects.filter(isRoomObject).filter(room => !room.manualFloor);
  const topology = computeWallTopology(walls);
  const { loops } = topology;
  const matches = assignWallLoopFootprints(rooms, loops);
  const room = rooms.find(r => "roomId" in target ? r.id === target.roomId
    : loops[matches.get(r.id)?.loopIndex ?? -1]?.id === target.loopId);
  const loop = "loopId" in target ? loops.find(l => l.id === target.loopId)
    : loops[matches.get(target.roomId)?.loopIndex ?? -1];
  const points = loop?.innerPolygon ?? (room && roomFootprint(room));
  if (!points) return null;
  const frame = roomFrame(points);
  return { objects, walls, rooms, topology, matches, room, loop, frame };
}

type Context = NonNullable<ReturnType<typeof roomResizeContext>>;
type ResizeResult = { error: string } | { updates: ObjectUpdateEntry[]; frame: RoomFrame };
const conflict = "This size would break a wall join or close off another room. Try a different fixed corner or a smaller change.";

function fitOpenings(objects: PlanObject[], changed: Map<string, WallObject>, updates: ObjectUpdateEntry[]) {
  const openings = objects.filter(isOpeningObject);
  const placed: typeof openings = [];
  for (const opening of openings) {
    const host = opening.hostWallId && changed.get(opening.hostWallId);
    if (!host) continue;
    if (opening.width > getWallArcLength(host) + 0.01) return "A door or window would no longer fit on its wall.";
    const pose = computeOpeningWorldPose(host, opening.offsetFromWallCenter, opening.width);
    const offsetFromWallCenter = pose.clampedOffset;
    const next = { ...opening, x: pose.x, y: pose.y, rotation: pose.rotation, offsetFromWallCenter };
    if (placed.some(o => o.hostWallId === host.id &&
        Math.abs(wallArcLengthFromOffset(host, o.offsetFromWallCenter) - wallArcLengthFromOffset(host, offsetFromWallCenter))
          < (o.width + opening.width) / 2 - 1 &&
        Math.min(o.sillHeight + o.height, opening.sillHeight + opening.height) > Math.max(o.sillHeight, opening.sillHeight) + 1)) {
      return "Move the doors or windows farther apart before shrinking this room.";
    }
    placed.push(next);
    if (distanceBetween(opening, next) > 0.001 || opening.rotation !== pose.rotation || opening.offsetFromWallCenter !== offsetFromWallCenter) {
      updates.push({
        id: opening.id,
        before: { x: opening.x, y: opening.y, rotation: opening.rotation, offsetFromWallCenter: opening.offsetFromWallCenter },
        after: { x: pose.x, y: pose.y, rotation: pose.rotation, offsetFromWallCenter },
      });
    }
  }
  return null;
}

/** Resize a closed perimeter and carry every endpoint attached to its moving walls.
 * The wall thickness stays fixed, so use the measured inside faces to refine the result. */
export function planRoomResize(project: ProjectData, target: RoomTarget, change: RoomResize): ResizeResult {
  const context = roomResizeContext(project, target);
  if (!context) return { error: "Select the room again." };
  const { frame, room, loop } = context;
  const goal = roomSizeGoal(frame, change);
  if (![goal.width, goal.depth].every(n => Number.isFinite(n) && n >= 200)) {
    return { error: "Enter a valid size with both dimensions at least 0.2 m." };
  }
  const dx = goal.width - frame.width, dy = goal.depth - frame.depth;
  if (Math.abs(dx) < 0.0001 && Math.abs(dy) < 0.0001) return { updates: [], frame };
  let result: ResizeResult;
  if (loop) {
    result = resizeWalls(project, context, loop, change, dx, dy);
  } else if (room) {
    const points = frame.points.map(roomStretch(frame, dx, dy, change));
    result = { updates: [roomUpdate(room, points)], frame: roomFrame(points) };
  } else return { error: "Select the room again." };
  if ("error" in result) return result;
  const changedIds = new Set(result.updates.map(u => u.id));
  const locked = context.objects.find(o => changedIds.has(o.id) &&
    (o.locked || project.layers.some(l => l.id === o.layerId && l.locked)));
  if (locked) return { error: `Unlock ${locked.name} or its layer before resizing this room.` };
  return result;
}

/** The topology shares one point per join. Carry X along connected vertical
 * walls and Y along horizontal walls so adjacent rectangles stay square. */
function connectedCoordinates({ topology }: Context, loop: DetectedWallLoop, axis: "x" | "y") {
  const graph = new Map<Point2D, Point2D[]>();
  for (const { subSegments } of topology.renderByWallId.values()) {
    for (const { start, end } of subSegments) {
      if (Math.abs(start[axis] - end[axis]) > EXACT_WALL_ENDPOINT_TOLERANCE_MM) continue;
      if (!graph.has(start)) graph.set(start, []);
      if (!graph.has(end)) graph.set(end, []);
      graph.get(start)!.push(end);
      graph.get(end)!.push(start);
    }
  }
  const connected = new Set(loop.centerlinePolygon);
  for (const point of connected) {
    for (const neighbor of graph.get(point) ?? []) connected.add(neighbor);
  }
  return connected;
}

function resizeWalls(project: ProjectData, context: Context, loop: DetectedWallLoop, change: RoomResize,
  dx: number, dy: number): ResizeResult {
  const { walls, rooms, topology, matches, objects } = context;
  const frame = bounds(loop.centerlinePolygon);
  const boundary = new Set(loop.wallIds);
  const moveX = connectedCoordinates(context, loop, "x");
  const moveY = connectedCoordinates(context, loop, "y");
  // Virtual face joins can be offset from the actual endpoint. Keep the offset.
  const endpoint = (point: Point2D, joint: Point2D) => (move: (p: Point2D) => Point2D) => {
    const next = move(joint);
    return {
      x: point.x + (moveX.has(joint) ? next.x - joint.x : 0),
      y: point.y + (moveY.has(joint) ? next.y - joint.y : 0),
    };
  };
  const connections = walls.map(wall => {
    const { start, end } = getWallEndpoints(wall);
    const segments = topology.renderByWallId.get(wall.id)?.subSegments;
    return { wall, start, end, moveStart: endpoint(start, segments?.[0]?.start ?? start),
      moveEnd: endpoint(end, segments?.at(-1)?.end ?? end) };
  });
  for (let step = 0; step < 10; step++) {
    const move = roomStretch(frame, dx, dy, change);
    const changed = new Map<string, WallObject>();
    const updates: ObjectUpdateEntry[] = [];
    for (const { wall, start, end, moveStart, moveEnd } of connections) {
      const a = moveStart(move), b = moveEnd(move);
      if (distanceBetween(a, start) < 0.00001 && distanceBetween(b, end) < 0.00001) continue;
      if (distanceBetween(a, b) < 80 || (b.x - a.x) * (end.x - start.x) + (b.y - a.y) * (end.y - start.y) <= 0) {
        return { error: conflict };
      }
      const { x, y, width, rotation, arcSagittaMm } = wall;
      const geometry = wallGeometryFromEndpoints(a, b);
      const after = boundary.has(wall.id) && arcSagittaMm
        ? { ...geometry, arcSagittaMm: arcSagittaMm * geometry.width / width }
        : geometry;
      changed.set(wall.id, syncWallGeometryFields(wall, after));
      updates.push({ id: wall.id, before: { x, y, width, rotation, arcSagittaMm }, after });
    }
    const nextWalls = walls.map(wall => changed.get(wall.id) ?? wall);
    const nextLoops = computeWallTopology(nextWalls).loops;
    const byId = new Map(nextLoops.map(l => [l.id, l]));
    const next = byId.get(loop.id);
    if (!next || nextLoops.length !== topology.loops.length || topology.loops.some(l => !byId.has(l.id))) return { error: conflict };
    const measured = roomFrame(next.innerPolygon);
    const goal = roomSizeGoal(context.frame, change, measured);
    const errorX = goal.width - measured.width, errorY = goal.depth - measured.depth;
    if (Math.abs(errorX) > 0.01 || Math.abs(errorY) > 0.01 ||
        (change.areaMm2 !== undefined && Math.abs(change.areaMm2 - measured.areaMm2) > 10)) {
      dx += errorX;
      dy += errorY;
      continue;
    }
    const overlap = wallOverlapError(nextWalls, new Set(changed.keys()), project.activeFloorId);
    if (overlap) return { error: overlap };
    for (const current of topology.loops) {
      if (!current.wallIds.some(id => changed.has(id))) continue;
      const updated = byId.get(current.id)!;
      if (!isSimplePolygon(updated.innerPolygon) || signedPolygonArea(updated.innerPolygon) <= 0 ||
          updated.minSpanMm < Math.min(current.minSpanMm, 200) - 0.01) return { error: conflict };
    }
    for (const room of rooms) {
      const match = matches.get(room.id);
      if (!match) continue;
      const current = topology.loops[match.loopIndex];
      const updated = byId.get(current.id)!;
      if (current.centerlinePolygon.length === updated.centerlinePolygon.length &&
          current.centerlinePolygon.every((p, i) => distanceBetween(p, updated.centerlinePolygon[i]) < 0.001)) continue;
      updates.push(roomUpdate(room, updated.centerlinePolygon));
    }
    const error = fitOpenings(objects, changed, updates);
    return error ? { error } : { updates, frame: measured };
  }
  return { error: "The walls cannot reach that size together. Adjust one dimension or drag a different edge." };
}
