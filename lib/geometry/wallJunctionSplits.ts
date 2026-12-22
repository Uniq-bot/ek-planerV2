import { isMeasurementObject, isOpeningObject, isWallObject, type PlanObject, type Point2D, type WallObject } from "@/types/objects";
import type { Layer } from "@/types/project";
import { distanceBetween } from "./math";
import { mmRound } from "./precision";
import { computeOpeningWorldPose, getWallEndpoints, syncWallGeometryFields, wallGeometryFromEndpoints } from "./wall";
import { refineArcCrossing, wallArcLengthFromOffset, wallArcOffsetFromLength, getWallArcMidpoint } from "./wallArc";
import { computeWallTopology } from "./wallJoins";

const MIN_FRAGMENT_MM = 25;
const openingClearanceMm = 1;
const floorOf = (wall: WallObject, activeFloor: string) => wall.floorId ?? activeFloor;
const atSameHeight = (a: WallObject, b: WallObject) =>
  Math.min(a.elevationMm + a.height, b.elevationMm + b.height) > Math.max(a.elevationMm, b.elevationMm) + 1;

interface Boundary {
  point: Point2D;
  along: number;
}
interface Piece {
  wall: WallObject;
  from: number;
  to: number;
}

export function splitWallJunctions(
  objects: PlanObject[], changedIds: ReadonlySet<string>, activeFloor: string, layers: readonly Layer[],
): { objects: PlanObject[]; wallsSplit: number; piecesAdded: number } {
  const noChanges = { objects, wallsSplit: 0, piecesAdded: 0 };
  const byLayer = new Map(layers.map((layer) => [layer.id, layer]));
  const walls = objects.filter(isWallObject).filter((wall) => wall.visible && byLayer.get(wall.layerId)?.visible !== false);
  const affectedFloors = new Set(walls.filter((wall) => changedIds.has(wall.id)).map((wall) => floorOf(wall, activeFloor)));
  if (!affectedFloors.size) return noChanges;
  const live = new Map(walls.map((wall) => [wall.id, wall]));
  const openingsByWall = new Map<string, Array<{ along: number; half: number }>>();
  for (const obj of objects) {
    if (!isOpeningObject(obj) || !obj.hostWallId) continue;
    const list = openingsByWall.get(obj.hostWallId) ?? [];
    list.push({ along: obj.offsetFromWallCenter, half: obj.width / 2 });
    openingsByWall.set(obj.hostWallId, list);
  }
  const alongWall = (wall: WallObject, point: Point2D) => {
    const rotation = wall.rotation * Math.PI / 180;
    return (point.x - wall.x) * Math.cos(rotation) + (point.y - wall.y) * Math.sin(rotation);
  };
  const byWall = new Map<string, Boundary[]>();
  for (const floor of affectedFloors) {
    const topology = computeWallTopology(walls.filter((wall) => floorOf(wall, activeFloor) === floor));
    const vertices = new Map<string, { point: Point2D; ids: Set<string> }>();
    for (const { wallId, subSegments } of topology.renderByWallId.values()) {
      for (const segment of subSegments) {
        for (const point of [segment.start, segment.end]) {
          const key = `${mmRound(point.x)}:${mmRound(point.y)}`;
          const entry = vertices.get(key) ?? { point: { x: mmRound(point.x), y: mmRound(point.y) }, ids: new Set<string>() };
          entry.ids.add(wallId);
          vertices.set(key, entry);
        }
      }
    }
    for (const { point: hit, ids } of vertices.values()) {
      if (ids.size < 2) continue;
      const meeting = [...ids].map((id) => live.get(id)!);
      const curve = meeting.find(wall => wall.arcSagittaMm);
      const line = meeting.find(wall => !wall.arcSagittaMm);
      const point = meeting.length === 2 && curve && line ? refineArcCrossing(curve, line, hit) : hit;
      for (const wall of meeting) {
        if (wall.locked || byLayer.get(wall.layerId)?.locked) continue;
        if (!meeting.some((other) => other.id !== wall.id && atSameHeight(wall, other) &&
            (changedIds.has(wall.id) || changedIds.has(other.id)))) continue;
        const along = alongWall(wall, point);
        if (along <= -wall.width / 2 + MIN_FRAGMENT_MM || along >= wall.width / 2 - MIN_FRAGMENT_MM) continue;
        if (meeting.some((other) => atSameHeight(wall, other) && openingsByWall.get(other.id)?.some(({ along, half }) =>
            Math.abs(wallArcLengthFromOffset(other, alongWall(other, point)) - wallArcLengthFromOffset(other, along)) <= half + openingClearanceMm))) continue;
        const list = byWall.get(wall.id) ?? [];
        list.push({ along, point });
        byWall.set(wall.id, list);
      }
    }
  }
  const usedIds = new Set(objects.map((obj) => obj.id));
  const piecesByWall = new Map<string, Piece[]>();
  let piecesAdded = 0;
  for (const [id, candidates] of byWall) {
    const wall = live.get(id)!;
    const { start, end } = getWallEndpoints(wall);
    const half = wall.width / 2;
    const boundaries: Boundary[] = [{ point: start, along: -half }];
    for (const cut of candidates.sort((a, b) => a.along - b.along)) {
      if (cut.along - boundaries.at(-1)!.along >= MIN_FRAGMENT_MM) boundaries.push(cut);
    }
    if (boundaries.length === 1) continue;
    boundaries.push({ point: end, along: half });
    const sagitta = distanceBetween(getWallArcMidpoint(wall), wall);
    const radius = sagitta > 1e-5 ? (half * half + sagitta * sagitta) / (2 * sagitta) : Infinity;
    let suffix = 2;
    const fragments = boundaries.slice(1).map((stop, index) => {
      const start = boundaries[index];
      let pieceId = id;
      if (index > 0) {
        do { pieceId = `${id}-split-${suffix++}`; } while (usedIds.has(pieceId));
        usedIds.add(pieceId);
      }
      const delta = Number.isFinite(radius) ? Math.asin(Math.min(1, stop.along / radius)) -
        Math.asin(Math.max(-1, start.along / radius)) : 0;
      const arcSagittaMm = delta ? Math.sign(wall.arcSagittaMm ?? 0) * radius * (1 - Math.cos(delta / 2)) : undefined;
      const geometry = wallGeometryFromEndpoints(start.point, stop.point);
      return {
        wall: syncWallGeometryFields({
          ...wall, ...geometry, id: pieceId, arcSagittaMm,
          name: index ? `${wall.name} · ${index + 1}` : wall.name,
        }),
        from: start.along, to: stop.along,
      };
    });
    piecesByWall.set(id, fragments);
    piecesAdded += fragments.length - 1;
  }
  if (!piecesByWall.size) return noChanges;
  const nextObjects = objects.flatMap((obj): PlanObject[] => {
    const pieces = piecesByWall.get(obj.id);
    if (pieces && isWallObject(obj)) return pieces.map((piece) => piece.wall);
    if (isOpeningObject(obj) && obj.hostWallId) {
      const hosted = piecesByWall.get(obj.hostWallId)?.find(({ from, to }) =>
        obj.offsetFromWallCenter >= from && obj.offsetFromWallCenter <= to);
      if (hosted) {
        const source = live.get(obj.hostWallId)!;
        const centerLength = (wallArcLengthFromOffset(source, hosted.from) + wallArcLengthFromOffset(source, hosted.to)) / 2;
        const offset = wallArcOffsetFromLength(hosted.wall, wallArcLengthFromOffset(source, obj.offsetFromWallCenter) - centerLength);
        const pose = computeOpeningWorldPose(hosted.wall, offset, obj.width);
        return [{ ...obj, x: pose.x, y: pose.y, rotation: pose.rotation, depth: pose.depth,
          offsetFromWallCenter: pose.clampedOffset, hostWallId: hosted.wall.id }];
      }
    }
    if (isMeasurementObject(obj) && obj.attachedRefs?.some(({ objectId }) => piecesByWall.has(objectId))) {
      return [{ ...obj, attachedRefs: obj.attachedRefs.flatMap((ref) => {
        const parts = piecesByWall.get(ref.objectId);
        if (!parts) return [ref];
        if (ref.anchor === "start") return [{ ...ref, objectId: parts[0].wall.id }];
        if (ref.anchor === "end") return [{ ...ref, objectId: parts.at(-1)!.wall.id }];
        // An original wall center is no longer guaranteed to identify a piece.
        return [];
      }) }];
    }
    return [obj];
  });
  return { objects: nextObjects, wallsSplit: piecesByWall.size, piecesAdded };
}
