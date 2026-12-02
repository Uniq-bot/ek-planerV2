import { isStructureObject, type FloorOpeningObject, type PlanObject, type StructureObject } from "@/types/objects";
import type { ProjectFloor } from "@/types/project";
import { deriveSceneModel } from "@/lib/3d/sceneModel";
import { polygonBounds, stairOpeningFootprintLocal } from "./stairGeometry";

const DEFAULT_STAIR_OPENING_CLEARANCE_MM = 100;

function effectiveFloorId(object: PlanObject, floorIds: Set<string>, activeFloorId: string): string {
  return object.floorId && floorIds.has(object.floorId) ? object.floorId : activeFloorId;
}

type StairStructure = StructureObject & { type: "stairs" };

function stairHasValidExtent(object: PlanObject): object is StairStructure {
  return isStructureObject(object) && object.type === "stairs" &&
    [object.x, object.y, object.width, object.depth, object.height, object.elevationMm, object.rotation]
      .every(Number.isFinite) && object.width > 0 && object.depth > 0 && object.height > 0;
}

function makeStairOpening(
  stair: StairStructure,
  targetFloor: ProjectFloor,
  surface: "floor" | "ceiling" = "floor"
): FloorOpeningObject {
  const clearance = Math.max(0, stair.openingClearanceMm ?? DEFAULT_STAIR_OPENING_CLEARANCE_MM);
  const footprint = stairOpeningFootprintLocal(stair, clearance);
  const bounds = polygonBounds(footprint);
  const isPolygon = ["l-shaped", "u-shaped", "spiral", "helical", "ladder"].includes(stair.stairShape ?? "straight");
  const openingOffsetX = stair.openingOffsetXmm ?? 0;
  const openingOffsetY = stair.openingOffsetYmm ?? 0;
  const rotationRad = stair.rotation * Math.PI / 180;
  const openingX = stair.x + openingOffsetX * Math.cos(rotationRad) - openingOffsetY * Math.sin(rotationRad);
  const openingY = stair.y + openingOffsetX * Math.sin(rotationRad) + openingOffsetY * Math.cos(rotationRad);
  const openingHeightMm = surface === "ceiling"
    ? targetFloor.elevationMm + targetFloor.defaultCeilingHeightMm
    : targetFloor.elevationMm;
  // Slabs are cut in plan, so a sloped flight's opening follows its horizontal
  // run and width (plus clearance), not the longer 3D diagonal stringer length.
  return {
    id: `floor-opening:stair:${stair.id}:${surface}:${targetFloor.id}`,
    type: "floor-opening",
    name: `${stair.name} ${surface} opening on ${targetFloor.name}`,
    x: openingX,
    y: openingY,
    width: bounds.width,
    depth: bounds.depth,
    height: 0,
    elevationMm: openingHeightMm,
    rotation: stair.rotation + (stair.openingRotationDeg ?? 0),
    layerId: "walls",
    visible: true,
    locked: true,
    floorId: targetFloor.id,
    openingType: "staircase",
    shape: isPolygon ? "polygon" : "rectangle",
    polygonPoints: isPolygon ? footprint : undefined,
    associatedElementId: stair.id,
    linkedStaircaseId: stair.id,
    clearanceMm: clearance,
    surface,
  };
}

/** Keeps stair openings as persisted project objects with IDs stable across edits and undo. */
export function syncStaircaseOpenings(
  objects: PlanObject[],
  floors: ProjectFloor[],
  activeFloorId: string
): PlanObject[] {
  const baseObjects = objects.filter(
    (object) => object.type !== "floor-opening" || !object.linkedStaircaseId
  );
  const floorIds = new Set(floors.map((floor) => floor.id));
  const floorsById = new Map(floors.map((floor) => [floor.id, floor]));
  const layerIds = [...new Set(baseObjects.map((object) => object.layerId))];
  const scene = deriveSceneModel({
    objects: baseObjects,
    layers: layerIds.map((id, order) => ({ id, name: id, visible: true, locked: false, order })),
    floors,
    activeFloorId,
    visibleFloorIds: floors.map((floor) => floor.id),
  });
  // Match the surfaces actually emitted by the 3D scene. Room outlines without
  // an enabled floor surface are not slabs, while inherited structural slabs
  // and closed wall-loop slabs are.
  const slabFloorIds = new Set([
    ...scene.rooms.filter((room) => room.floorSurfaceEnabled).map((room) => room.floorId),
    ...scene.loopFloors.map((loop) => loop.floorId),
    ...scene.structuralSlabs.map((slab) => slab.floorId),
  ]);
  const ceilingFloorIds = new Set([
    ...scene.rooms.filter((room) => !room.manualFloor && !room.hasSlabAbove).map((room) => room.floorId),
    ...scene.loopFloors.filter((loop) => !loop.hasSlabAbove).map((loop) => loop.floorId),
  ]);
  const openings: FloorOpeningObject[] = [];

  for (const candidate of baseObjects) {
    if (!stairHasValidExtent(candidate) || candidate.openingAuto === false) continue;
    const sourceFloorId = effectiveFloorId(candidate, floorIds, activeFloorId);
    const sourceFloor = floorsById.get(sourceFloorId);
    if (!sourceFloor) continue;
    const fromFloor = candidate.fromFloorId ? floorsById.get(candidate.fromFloorId) : undefined;
    const toFloor = candidate.toFloorId ? floorsById.get(candidate.toFloorId) : undefined;
    const connectedFloors = fromFloor && toFloor;
    const stairBaseFloor = fromFloor ?? sourceFloor;
    const stairBottomMm = connectedFloors
      ? Math.min(fromFloor.elevationMm, toFloor.elevationMm) + candidate.elevationMm
      : stairBaseFloor.elevationMm + candidate.elevationMm;
    const stairRiseMm = connectedFloors
      ? Math.abs(toFloor.elevationMm - fromFloor.elevationMm)
      : fromFloor?.floorToFloorHeightMm ?? sourceFloor.floorToFloorHeightMm ?? candidate.height;
    const stairTopMm = stairBottomMm + stairRiseMm;
    for (const targetFloor of floors) {
      const slabTopMm = targetFloor.elevationMm;
      const slabBottomMm = slabTopMm - targetFloor.slabThicknessMm;
      if (
        targetFloor.elevationMm <= stairBottomMm ||
        Math.min(stairTopMm, slabTopMm) <= Math.max(stairBottomMm, slabBottomMm) ||
        !slabFloorIds.has(targetFloor.id)
      ) continue;
      openings.push(makeStairOpening(candidate, targetFloor));
    }

    for (const ceilingFloor of floors) {
      if (
        ceilingFloor.defaultCeilingHeightMm <= 0 ||
        !ceilingFloorIds.has(ceilingFloor.id)
      ) continue;
      const ceilingElevationMm = ceilingFloor.elevationMm + ceilingFloor.defaultCeilingHeightMm;
      const ceilingBottomMm = ceilingElevationMm;
      const ceilingTopMm = ceilingElevationMm + ceilingFloor.ceilingThicknessMm;
      const headroomMm = Math.max(0, candidate.headroomClearanceMm ?? 2100);
      const stairIntersectsCeiling = stairTopMm + headroomMm >= ceilingBottomMm && stairBottomMm < ceilingTopMm;
      if (stairIntersectsCeiling) openings.push(makeStairOpening(candidate, ceilingFloor, "ceiling"));
    }
  }

  return [...baseObjects, ...openings];
}
