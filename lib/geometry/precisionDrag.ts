import { isMeasurementObject, isOpeningObject, isWallObject, type OpeningObject, type PlanObject, type Point2D, type WallObject } from "@/types/objects";
import type { Layer } from "@/types/project";
import { computeSnap, type SnapOptions, type SnapResult } from "@/lib/snapping/snapEngine";
import { distanceBetween } from "./math";
import { computeOpeningWorldPose, getWallEndpoints, syncWallGeometryFields } from "./wall";
import { sameWallFinish, wallOverlapError, wallsOverlapAlongLane } from "./wallOverlap";

export type DragAxis = "x" | "y";

/** Choose once per uninterrupted Shift hold, using the initial direction of the drag. */
export function getDragAxis(origin: Point2D, pointer: Point2D): DragAxis {
  return Math.abs(pointer.x - origin.x) >= Math.abs(pointer.y - origin.y) ? "x" : "y";
}

export function constrainDragPoint(origin: Point2D, point: Point2D, axis: DragAxis | null): Point2D {
  if (axis === "x") return { x: point.x, y: origin.y };
  if (axis === "y") return { x: origin.x, y: point.y };
  return point;
}

const CENTERLINE_EPS_MM = 0.0001;

/** Translate the entire selection by the correction at the dragged wall's best-fitting end. */
export function snapWallTranslation(
  wall: WallObject,
  options: SnapOptions,
  axis: DragAxis | null,
): SnapResult | null {
  if (!options.settings.snapEnabled || (!options.settings.snapEndpoint && !options.settings.snapWall)) return null;
  const center = options.rawPoint;
  const ends = getWallEndpoints({ ...wall, ...center });
  const fixedAxis = axis === "x" ? "y" : axis === "y" ? "x" : null;
  let best: SnapResult | null = null;
  let bestDistance = Infinity;
  for (const end of [ends.start, ends.end]) {
    const snap = computeSnap({
      ...options, rawPoint: end, wallEndpointCapture: true,
      acceptsWallTarget: (target) => !fixedAxis || Math.abs(target[fixedAxis] - end[fixedAxis]) <= CENTERLINE_EPS_MM,
    });
    if (!snap.endpointHighlight) continue;
    const distance = distanceBetween(end, snap.point);
    // Favor a corner over a projection onto the side of a wall.
    if (best && (best.kinds[0] === snap.kinds[0] ? distance >= bestDistance : best.kinds[0] === "endpoint")) continue;
    bestDistance = distance;
    best = {
      ...snap,
      point: constrainDragPoint(center, {
        x: center.x + snap.point.x - end.x,
        y: center.y + snap.point.y - end.y,
      }, axis),
    };
  }
  return best;
}

/** Keep useful snaps along the chosen axis without letting a magnet override it. */
export function constrainDragSnap(
  origin: Point2D,
  rawPoint: Point2D,
  snap: SnapResult,
  axis: DragAxis | null,
): SnapResult {
  if (!axis) return snap;
  const fixedAxis = axis === "x" ? "y" : "x";
  if (Math.abs(origin[fixedAxis] - snap.point[fixedAxis]) <= CENTERLINE_EPS_MM) {
    return { ...snap, point: constrainDragPoint(origin, snap.point, axis) };
  }
  const kinds = snap.kinds.filter((kind) => kind === "alignment" || kind === "grid");
  if (kinds.length === 0) {
    return { point: rawPoint, kinds: [], guides: [], snapped: false };
  }
  return {
    point: constrainDragPoint(origin, snap.point, axis),
    kinds,
    guides: snap.guides.filter((guide) => guide.orientation === (axis === "x" ? "vertical" : "horizontal")),
    snapped: true,
  };
}

const MERGE_EPS_MM = 1;
const TANGENT_EPS = 0.001;
const REVERSED_DOOR_SWING = {
  "left-in": "right-out",
  "left-out": "right-in",
  "right-in": "left-out",
  "right-out": "left-in",
} as const;

function wallDirection(wall: WallObject): Point2D {
  const radians = wall.rotation * Math.PI / 180;
  return { x: Math.cos(radians), y: Math.sin(radians) };
}

function alongWall(point: Point2D, center: Point2D, direction: Point2D): number {
  return (point.x - center.x) * direction.x + (point.y - center.y) * direction.y;
}

type MergeCandidate = {
  wall: WallObject;
  minimum: number;
  maximum: number;
  across: number;
  overlap: number;
};

function findMergeCandidate(
  moved: WallObject,
  objects: readonly PlanObject[],
  activeFloorId: string,
  axisLock: DragAxis | null,
): MergeCandidate | null {
  if (Math.abs(moved.arcSagittaMm ?? 0) > CENTERLINE_EPS_MM) return null;
  const { start, end } = getWallEndpoints(moved);
  let nearest: MergeCandidate | null = null;

  for (const wall of objects) {
    if (!isWallObject(wall) || wall.id === moved.id ||
        Math.abs(wall.arcSagittaMm ?? 0) > CENTERLINE_EPS_MM ||
        !wallsOverlapAlongLane(moved, wall, activeFloorId)) continue;

    const direction = wallDirection(wall);
    const relativeAngle = (moved.rotation - wall.rotation) * Math.PI / 180;
    if (Math.abs(Math.sin(relativeAngle)) > TANGENT_EPS) continue;

    const offset = alongWall(moved, wall, direction);
    const projectedCenter = {
      x: wall.x + direction.x * offset,
      y: wall.y + direction.y * offset,
    };
    const fixedAxis = axisLock ? (axisLock === "x" ? "y" : "x") : null;
    if (fixedAxis && Math.abs(projectedCenter[fixedAxis] - moved[fixedAxis]) > CENTERLINE_EPS_MM) continue;

    const startOffset = alongWall(start, wall, direction);
    const endOffset = alongWall(end, wall, direction);
    const minimum = Math.min(startOffset, endOffset);
    const maximum = Math.max(startOffset, endOffset);
    const overlap = Math.min(maximum, wall.width / 2) - Math.max(minimum, -wall.width / 2);
    if (overlap <= MERGE_EPS_MM) continue;

    const across = Math.hypot(projectedCenter.x - moved.x, projectedCenter.y - moved.y);
    if (!nearest || across < nearest.across - MERGE_EPS_MM ||
        (Math.abs(across - nearest.across) <= MERGE_EPS_MM && overlap > nearest.overlap)) {
      nearest = { wall, across, minimum, maximum, overlap };
    }
  }
  return nearest;
}

function openingsCollide(a: OpeningObject, b: OpeningObject): boolean {
  const lateralOverlap = Math.min(a.offsetFromWallCenter + a.width / 2, b.offsetFromWallCenter + b.width / 2) -
    Math.max(a.offsetFromWallCenter - a.width / 2, b.offsetFromWallCenter - b.width / 2);
  const verticalOverlap = Math.min(a.sillHeight + a.height, b.sillHeight + b.height) - Math.max(a.sillHeight, b.sillHeight);
  return lateralOverlap > MERGE_EPS_MM && verticalOverlap > MERGE_EPS_MM;
}

type WallAnchor = "start" | "end" | "center";

function findEquivalentAnchor(point: Point2D, wall: WallObject): WallAnchor | null {
  const { start, end } = getWallEndpoints(wall);
  const anchors = { start, end, center: wall };
  return (Object.keys(anchors) as WallAnchor[]).find((key) =>
    Math.hypot(point.x - anchors[key].x, point.y - anchors[key].y) <= MERGE_EPS_MM
  ) ?? null;
}

export type WallMergeResult =
  | { kind: "none" }
  | { kind: "blocked"; reason: string }
  | { kind: "merge"; objects: PlanObject[]; wallId: string };

/** Make a single straight wall from the union of two overlapping centerline intervals. */
export function planWallMerge(
  source: WallObject,
  position: Point2D,
  objects: PlanObject[],
  activeFloorId: string,
  layers: Layer[],
  axisLock: DragAxis | null = null,
  operation: "drag" | "draw" = "drag",
): WallMergeResult {
  const moved = { ...source, ...position };
  const candidate = findMergeCandidate(moved, objects, activeFloorId, axisLock);
  if (!candidate) return { kind: "none" };
  const { wall: target, minimum, maximum } = candidate;
  // Only an explicit Alt-drag may realign parallel walls on different centerlines.
  if (operation === "draw") {
    const angle = (target.rotation - source.rotation) * Math.PI / 180;
    if (candidate.across + Math.abs(Math.sin(angle)) * source.width / 2 > MERGE_EPS_MM) return { kind: "none" };
  }
  const isLocked = (object: PlanObject) => object.locked || layers.some((layer) => layer.id === object.layerId && layer.locked);
  if (isLocked(target) || isLocked(source) ||
    !target.visible || layers.some((layer) => layer.id === target.layerId && !layer.visible)) {
    return { kind: "blocked", reason: "Show and unlock both walls before merging." };
  }

  const matchingDimensions = Math.abs(source.depth - target.depth) <= CENTERLINE_EPS_MM &&
    Math.abs(source.height - target.height) <= CENTERLINE_EPS_MM &&
    Math.abs(source.elevationMm - target.elevationMm) <= CENTERLINE_EPS_MM;
  if (!matchingDimensions || source.layerId !== target.layerId || source.groupId !== target.groupId ||
      !sameWallFinish(source, target) || Boolean(source.preciseWallEnds) !== Boolean(target.preciseWallEnds)) {
    return { kind: "blocked", reason: "To merge, both walls need matching dimensions, finish, layer and end settings." };
  }

  const left = Math.min(-target.width / 2, minimum);
  const right = Math.max(target.width / 2, maximum);
  const midpoint = (left + right) / 2;
  const direction = wallDirection(target);
  const merged = syncWallGeometryFields(target, {
    x: target.x + direction.x * midpoint,
    y: target.y + direction.y * midpoint,
    width: right - left,
  });
  const updatedOpenings = new Map<string, OpeningObject>();
  for (const object of objects) {
    if (!isOpeningObject(object)) continue;
    const fromWall = object.hostWallId === source.id ? moved : object.hostWallId === target.id ? target : null;
    if (!fromWall) continue;

    const oldPose = computeOpeningWorldPose(fromWall, object.offsetFromWallCenter, object.width);
    const offset = alongWall(oldPose, merged, direction);
    if (Math.abs(offset) + object.width / 2 > merged.width / 2 + MERGE_EPS_MM) {
      return { kind: "blocked", reason: "Merging would leave a door or window outside the wall." };
    }
    const newPose = computeOpeningWorldPose(merged, offset, object.width);
    const relativeRotation = (fromWall.rotation - target.rotation) * Math.PI / 180;
    const nextOpening: OpeningObject = {
      ...object,
      x: newPose.x,
      y: newPose.y,
      rotation: newPose.rotation,
      depth: newPose.depth,
      hostWallId: target.id,
      offsetFromWallCenter: newPose.clampedOffset,
      doorSwing: Math.cos(relativeRotation) < 0
        ? REVERSED_DOOR_SWING[object.doorSwing]
        : object.doorSwing,
    };
    if (isLocked(object) && (nextOpening.hostWallId !== object.hostWallId ||
       Math.hypot(nextOpening.x - object.x, nextOpening.y - object.y) > CENTERLINE_EPS_MM)) {
      return { kind: "blocked", reason: "Unlock the attached door or window before merging." };
    }
    if ([...updatedOpenings.values()].some((other) => openingsCollide(nextOpening, other))) {
      return { kind: "blocked", reason: "Move the overlapping doors or windows before merging these walls." };
    }
    updatedOpenings.set(object.id, nextOpening);
  }

  const mergedObjects = objects.filter((object) => object.id !== source.id).map((object) => {
    if (object.id === target.id) return merged;
    const opening = updatedOpenings.get(object.id);
    if (opening) return opening;
    if (!isMeasurementObject(object) || !object.attachedRefs?.some((ref) =>
      ref.objectId === source.id || ref.objectId === target.id)) return object;

    // An interior join ceases to be an endpoint. Preserve measurements rather than
    // moving them to the extended wall's end or leaving a dangling reference.
    return {
      ...object,
      attachedRefs: object.attachedRefs.flatMap((ref) => {
        if (ref.objectId !== source.id && ref.objectId !== target.id) return [ref];
        const point = { x: object.x + (object.points[ref.pointIndex]?.x ?? 0), y: object.y + (object.points[ref.pointIndex]?.y ?? 0) };
        const anchor = findEquivalentAnchor(point, merged);
        return anchor ? [{ ...ref, objectId: target.id, anchor }] : [];
      }),
    };
  });
  const overlap = wallOverlapError(mergedObjects, new Set([target.id]), activeFloorId);
  if (overlap) return { kind: "blocked", reason: "The merged wall would overlap a third wall." };
  return { kind: "merge", objects: mergedObjects, wallId: target.id };
}
