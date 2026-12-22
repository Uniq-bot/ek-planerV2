import type {
  PlanObject,
  Point2D,
  StairDesignValues,
  StairWallAlignmentMode,
  StructureObject,
  WallObject,
} from "@/types/objects";
import type { Layer, ProjectFloor } from "@/types/project";
import { isStructureObject, isWallObject } from "@/types/objects";
import { deriveSceneModel } from "@/lib/3d/sceneModel";
import { rectanglePolygon, isPolygonContained, polygonsOverlap } from "@/lib/geometry/floorOpening";
import { getWallArcPoints } from "@/lib/geometry/wallArc";
import { insetPolygon } from "@/lib/geometry/insetPolygon";
import { syncStaircaseOpenings } from "./stairOpenings";
import {
  polygonBounds,
  stairFootprintLocal,
  stairOpeningFootprintLocal,
  transformStairLocalPolygon,
} from "./stairGeometry";

export interface StairPlacementSettings extends StairDesignValues {
  wallAlignmentAuto?: boolean;
  manualPositionOverride?: boolean;
  wallAlignmentMode?: StairWallAlignmentMode;
  wallSnapDistanceMm?: number;
  wallClearanceMm?: number;
  headroomClearanceMm?: number;
  openingOffsetXmm?: number;
  openingOffsetYmm?: number;
  openingRotationDeg?: number;
  rotationDeg?: number;
}

export interface StairWallSnap {
  wallId: string;
  wallName: string;
  side: "left" | "right";
}

export interface StairPlacementPreview {
  x: number;
  y: number;
  rotation: number;
  width: number;
  depth: number;
  footprint: Point2D[];
  openingFootprint: Point2D[];
  openingEnabled: boolean;
  wallSnap: StairWallSnap | null;
  destinationFloorId?: string;
  openingWithinSlab: boolean;
  warnings: string[];
  valid: boolean;
}

interface SlabFootprint {
  points: Point2D[];
  insetMm: number;
}

function floorIdOf(object: PlanObject, activeFloorId: string): string {
  return object.floorId ?? activeFloorId;
}

/** Deriving boundaries requires an all-layer scene, even for a hidden floor.
 * Defer it until placement begins and reuse it for this project snapshot. */
export function createSlabFootprintReader(objects: PlanObject[], floors: ProjectFloor[], activeFloorId: string) {
  let footprints: Map<string, SlabFootprint[]> | undefined;
  return () => footprints ??= getFloorSlabFootprints(objects, floors, activeFloorId);
}

/** Builds plan boundaries once for use during high-frequency placement previews. */
export function getFloorSlabFootprints(
  objects: PlanObject[],
  floors: ProjectFloor[],
  activeFloorId: string
): Map<string, SlabFootprint[]> {
  const floorById = new Map(floors.map((floor) => [floor.id, floor]));
  const result = new Map<string, SlabFootprint[]>();
  const layerIds = [...new Set(objects.map((object) => object.layerId))];
  const scene = deriveSceneModel({
    objects,
    layers: layerIds.map((id, order) => ({ id, name: id, visible: true, locked: false, order })),
    floors,
    activeFloorId,
    visibleFloorIds: floors.map((floor) => floor.id),
  });
  for (const room of scene.rooms.filter((candidate) => candidate.floorSurfaceEnabled)) {
    const footprints = result.get(room.floorId) ?? [];
    footprints.push({
      points: room.footprint ?? rectanglePolygon(room.xMm, room.yMm, room.widthMm, room.depthMm, room.rotationRad * 180 / Math.PI),
      insetMm: room.slabInsetMm,
    });
    result.set(room.floorId, footprints);
  }
  for (const loop of scene.loopFloors) {
    const footprints = result.get(loop.floorId) ?? [];
    footprints.push({ points: loop.points, insetMm: loop.slabInsetMm });
    result.set(loop.floorId, footprints);
  }
  for (const slab of scene.structuralSlabs) {
    const points = slab.points ?? rectanglePolygon(
      slab.xMm ?? 0,
      slab.yMm ?? 0,
      slab.widthMm ?? 0,
      slab.depthMm ?? 0,
      (slab.rotationRad ?? 0) * 180 / Math.PI
    );
    const footprints = result.get(slab.floorId) ?? [];
    footprints.push({ points, insetMm: slab.insetMm });
    result.set(slab.floorId, footprints);
  }

  const resolve = (floorId: string, visited = new Set<string>()): SlabFootprint[] => {
    if (visited.has(floorId)) return [];
    visited.add(floorId);
    const direct = result.get(floorId) ?? [];
    if (direct.length) return direct;
    const sourceId = floorById.get(floorId)?.slabSourceFloorId;
    return sourceId ? resolve(sourceId, visited).map(slab => ({
      ...slab, insetMm: floorById.get(floorId)!.slabInsetMm,
    })) : [];
  };

  for (const floor of floors) result.set(floor.id, resolve(floor.id));
  return result;
}

export function stairDragPose(start: Point2D, end: Point2D) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const vertical = Math.abs(dy) > Math.abs(dx);
  return {
    widthMm: Math.round(Math.max(Math.abs(dx), Math.abs(dy))),
    depthMm: Math.round(Math.min(Math.abs(dx), Math.abs(dy))),
    rotationDeg: vertical ? (dy > 0 ? 90 : 270) : (dx > 0 ? 0 : 180),
  };
}

function normalizedDegrees(degrees: number): number {
  return ((degrees % 360) + 360) % 360;
}

function alignmentCandidates(
  point: Point2D,
  settings: StairPlacementSettings,
  walls: WallObject[],
  sourceFloorId: string
): Array<{ x: number; y: number; rotation: number; snap: StairWallSnap; distance: number }> {
  if (settings.wallAlignmentAuto === false || settings.manualPositionOverride) return [];
  const mode = settings.wallAlignmentMode ?? "auto";
  if (mode === "center") return [];
  const snapDistance = Math.max(0, settings.wallSnapDistanceMm ?? 700);
  const clearance = Math.max(0, settings.wallClearanceMm ?? 80);
  const halfWidth = Math.max(1, settings.widthMm) / 2;
  const halfDepth = Math.max(1, settings.depthMm) / 2;

  return walls.flatMap((wall) => {
    if (!wall.visible || (wall.floorId ?? sourceFloorId) !== sourceFloorId) return [];
    // A curved wall has no straight face parallel to its chord.
    if (wall.arcSagittaMm && getWallArcPoints(wall).length > 2) return [];
    // Use the closest wall-relative quarter turn to the requested plan heading.
    const turns = Math.round(((settings.rotationDeg ?? wall.rotation) - wall.rotation) / 90);
    const rotation = normalizedDegrees(wall.rotation + turns * 90);
    const alongRadius = turns % 2 ? halfDepth : halfWidth;
    const normalRadius = turns % 2 ? halfWidth : halfDepth;
    if (wall.width < 2 * (alongRadius + clearance)) return [];
    const radians = wall.rotation * Math.PI / 180;
    const tangent = { x: Math.cos(radians), y: Math.sin(radians) };
    const normal = { x: -tangent.y, y: tangent.x };
    const relative = { x: point.x - wall.x, y: point.y - wall.y };
    const along = relative.x * tangent.x + relative.y * tangent.y;
    const limit = wall.width / 2 - alongRadius - clearance;
    const clampedAlong = Math.max(-limit, Math.min(limit, along));
    const endMiss = Math.abs(along - clampedAlong);
    if (endMiss > snapDistance) return [];
    const signedSide = relative.x * normal.x + relative.y * normal.y;
    const side: "left" | "right" = mode === "auto"
      ? signedSide < 0 ? "right" : "left"
      : mode;
    const sign = side === "left" ? 1 : -1;
    const centerDistance = wall.depth / 2 + normalRadius + clearance;
    const x = wall.x + tangent.x * clampedAlong + normal.x * sign * centerDistance;
    const y = wall.y + tangent.y * clampedAlong + normal.y * sign * centerDistance;
    const distance = Math.hypot(point.x - x, point.y - y);
    return distance <= snapDistance
      ? [{ x, y, rotation, snap: { wallId: wall.id, wallName: wall.name, side }, distance }]
      : [];
  });
}

function destinationFloor(
  settings: StairPlacementSettings,
  floors: ProjectFloor[],
  sourceFloorId: string
): ProjectFloor | undefined {
  const explicit = floors.find((floor) => floor.id === settings.toFloorId && floor.id !== sourceFloorId);
  if (explicit) return explicit;
  const source = floors.find((floor) => floor.id === sourceFloorId);
  return source
    ? floors.filter((floor) => floor.elevationMm > source.elevationMm).sort((a, b) => a.elevationMm - b.elevationMm)[0]
    : undefined;
}

function isBlocker(object: PlanObject): object is WallObject | StructureObject {
  return isWallObject(object) || (isStructureObject(object) && ["beam", "column", "stairs"].includes(object.type));
}

function intersectsBlocker(points: Point2D[], object: WallObject | StructureObject) {
  if (isWallObject(object) && object.arcSagittaMm) {
    const path = getWallArcPoints(object);
    return path.slice(1).some((b, index) => {
      const a = path[index];
      const dx = b.x - a.x, dy = b.y - a.y;
      return polygonsOverlap(points, rectanglePolygon(
        (a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(dx, dy),
        object.depth, Math.atan2(dy, dx) * 180 / Math.PI
      ));
    });
  }
  return polygonsOverlap(points, rectanglePolygon(object.x, object.y, object.width, object.depth, object.rotation));
}

/** Resolves wall alignment and opening checks without mutating project state. */
export function resolveStairPlacement(
  point: Point2D,
  settings: StairPlacementSettings,
  walls: WallObject[],
  objects: PlanObject[],
  floors: ProjectFloor[],
  activeFloorId: string,
  slabFootprints: Map<string, SlabFootprint[]>
): StairPlacementPreview {
  const sourceFloorId = floors.some((floor) => floor.id === settings.fromFloorId)
    ? settings.fromFloorId
    : activeFloorId;
  const destination = destinationFloor(settings, floors, sourceFloorId);
  const sourceFloor = floors.find((floor) => floor.id === sourceFloorId);
  const openingFloor = destination && sourceFloor && destination.elevationMm < sourceFloor.elevationMm
    ? sourceFloor
    : destination;
  const candidates = alignmentCandidates(point, settings, walls, sourceFloorId);
  const selectedSnap = candidates.sort((a, b) => a.distance - b.distance)[0];
  const x = selectedSnap?.x ?? point.x;
  const y = selectedSnap?.y ?? point.y;
  const rotation = selectedSnap?.rotation ?? settings.rotationDeg ?? 0;
  const stairShape = settings.stairShape ?? "straight";
  const dimensions: StructureObject = {
    id: "stair-placement-preview",
    type: "stairs",
    name: "Staircase",
    x,
    y,
    width: settings.widthMm,
    depth: settings.depthMm,
    height: 1,
    elevationMm: 0,
    rotation,
    layerId: "walls",
    visible: true,
    locked: false,
    material: "concrete",
    stairShape,
    stepCount: settings.stepCount,
    stepDepthMm: settings.stepDepthMm,
    landingCount: settings.landingCount,
    spiralOuterRadiusMm: settings.spiralOuterRadiusMm,
    centralPoleEnabled: settings.centralPoleEnabled,
    centralPoleRadiusMm: settings.centralPoleRadiusMm,
    stairOpeningShape: settings.stairOpeningShape,
  };
  const footprint = transformStairLocalPolygon(stairFootprintLocal(dimensions), x, y, rotation);
  const openingLocal = stairOpeningFootprintLocal(dimensions, settings.openingClearanceMm ?? 100);
  const openingOffsetX = settings.openingOffsetXmm ?? 0;
  const openingOffsetY = settings.openingOffsetYmm ?? 0;
  const rotationRad = rotation * Math.PI / 180;
  const openingCenter = {
    x: x + openingOffsetX * Math.cos(rotationRad) - openingOffsetY * Math.sin(rotationRad),
    y: y + openingOffsetX * Math.sin(rotationRad) + openingOffsetY * Math.cos(rotationRad),
  };
  const openingFootprint = transformStairLocalPolygon(
    openingLocal,
    openingCenter.x,
    openingCenter.y,
    rotation + (settings.openingRotationDeg ?? 0)
  );
  const footprintBounds = polygonBounds(footprint);
  const warnings: string[] = [];
  let valid = true;
  let openingWithinSlab = true;

  const sourceSlabs = slabFootprints.get(sourceFloorId) ?? [];
  if (sourceSlabs.length > 0 && !sourceSlabs.some(({ points, insetMm }) =>
    isPolygonContained(footprint, insetMm > 0 ? insetPolygon(points, insetMm) : points)
  )) {
    valid = false;
    warnings.push(`Stair footprint extends beyond the ${sourceFloor?.name ?? "starting floor"} boundary.`);
  }

  if (openingFloor && settings.openingAuto !== false) {
    const targetSlabs = slabFootprints.get(openingFloor.id) ?? [];
    if (targetSlabs.length > 0) {
      const contained = targetSlabs.some(({ points, insetMm }) =>
        isPolygonContained(openingFootprint, insetMm > 0 ? insetPolygon(points, insetMm) : points)
      );
      openingWithinSlab = contained;
      if (!contained) {
        valid = false;
        warnings.push(`Opening extends beyond the ${openingFloor.name} slab boundary.`);
      }
    } else {
      warnings.push(`No slab boundary was found on ${openingFloor.name}; add a room or closed wall loop to generate its opening.`);
    }
  }

  const sourceCollision = objects.some((object) => {
    if (!isBlocker(object) || !object.visible || floorIdOf(object, activeFloorId) !== sourceFloorId) return false;
    if (selectedSnap?.snap.wallId === object.id) return false;
    return intersectsBlocker(footprint, object);
  });
  if (sourceCollision) {
    valid = false;
    warnings.push("Stair footprint intersects a wall or structural element on the starting floor.");
  }

  if (openingFloor && settings.openingAuto !== false) {
    const openingCollision = objects.some((object) => {
      if (!isBlocker(object) || !object.visible || floorIdOf(object, activeFloorId) !== openingFloor.id) return false;
      // A matching flight continuing upward from the landing shares the
      // stairwell. Offset, rotated or unrelated stairs still need checking.
      if (object.type === "stairs" && destination && sourceFloor &&
          destination.elevationMm > sourceFloor.elevationMm &&
          object.fromFloorId === destination.id &&
          floors.some(f => f.id === object.toFloorId && f.elevationMm > destination.elevationMm) &&
          object.stairShape === stairShape && object.stairShape === "u-shaped" &&
          object.width === dimensions.width && object.depth === dimensions.depth &&
          Math.hypot(object.x - x, object.y - y) < 0.01 &&
          normalizedDegrees(object.rotation) === normalizedDegrees(rotation) &&
          !openingOffsetX && !openingOffsetY && !settings.openingRotationDeg) return false;
      return intersectsBlocker(openingFootprint, object);
    });
    if (openingCollision) warnings.push("Opening clearance overlaps a wall, beam, column, or another stair on the destination floor.");
  }

  const headroom = Math.max(0, settings.headroomClearanceMm ?? 2100);
  if (headroom > 0 && destination && sourceFloorId !== destination.id && sourceFloor) {
    const verticalExtent = Math.abs(destination.elevationMm - sourceFloor.elevationMm);
    if (verticalExtent < headroom) warnings.push(`Floor connection provides less than ${headroom} mm of headroom clearance.`);
  }

  return {
    x,
    y,
    rotation,
    width: footprintBounds.width,
    depth: footprintBounds.depth,
    footprint,
    openingFootprint,
    openingEnabled: settings.openingAuto !== false,
    wallSnap: selectedSnap?.snap ?? null,
    destinationFloorId: destination?.id,
    openingWithinSlab,
    warnings,
    valid,
  };
}

/** Checks an existing stair at its current edited pose without applying wall snapping. */
export function resolveExistingStairPlacement(
  stair: StructureObject,
  objects: PlanObject[],
  floors: ProjectFloor[],
  activeFloorId: string,
  layers: Layer[]
): StairPlacementPreview {
  const placement = resolveStairPlacement(
    { x: stair.x, y: stair.y },
    {
      stairShape: stair.stairShape ?? "straight",
      stepCount: stair.stepCount ?? 15,
      stepDepthMm: stair.stepDepthMm ?? 240,
      landingCount: stair.landingCount ?? 1,
      widthMm: stair.width,
      depthMm: stair.depth,
      fromFloorId: stair.fromFloorId ?? stair.floorId ?? activeFloorId,
      toFloorId: stair.toFloorId ?? "",
      spiralOuterRadiusMm: stair.spiralOuterRadiusMm,
      spiralInnerRadiusMm: stair.spiralInnerRadiusMm,
      spiralTurns: stair.spiralTurns,
      clockwise: stair.clockwise,
      centralPoleEnabled: stair.centralPoleEnabled,
      centralPoleRadiusMm: stair.centralPoleRadiusMm,
      openingAuto: stair.openingAuto,
      openingClearanceMm: stair.openingClearanceMm,
      stairOpeningShape: stair.stairOpeningShape,
      headroomClearanceMm: stair.headroomClearanceMm,
      openingOffsetXmm: stair.openingOffsetXmm,
      openingOffsetYmm: stair.openingOffsetYmm,
      openingRotationDeg: stair.openingRotationDeg,
      rotationDeg: stair.rotation,
      wallAlignmentAuto: false,
      manualPositionOverride: true,
    },
    objects.filter(isWallObject),
    objects.filter((object) => object.id !== stair.id),
    floors,
    activeFloorId,
    getFloorSlabFootprints(objects, floors, activeFloorId)
  );
  if (stair.openingAuto === false) return placement;

  // Validate against the same resolved room and wall-loop slab perimeters used
  // by the 3D renderer. This prevents edits from silently dropping a cutout
  // when the approximate placement footprint differs from the rendered slab.
  const currentObjects = syncStaircaseOpenings(
    objects.map((object) => object.id === stair.id ? stair : object),
    floors,
    activeFloorId
  );
  const scene = deriveSceneModel({
    objects: currentObjects,
    layers,
    floors,
    activeFloorId,
  });
  const openingIds = new Set(scene.floorOpenings
    .filter((opening) => opening.linkedStaircaseId === stair.id && opening.surface === "floor")
    .map((opening) => opening.id));
  if (openingIds.size > 0) {
    const invalidIds = new Set(scene.diagnostics
      .filter((diagnostic) => diagnostic.id.startsWith("floor-opening-footprint:"))
      .map((diagnostic) => diagnostic.id.slice("floor-opening-footprint:".length)));
    const openingWithinSlab = [...openingIds].every((id) => !invalidIds.has(id));
    return {
      ...placement,
      openingWithinSlab,
      valid: placement.valid && openingWithinSlab,
    };
  }
  return placement;
}
