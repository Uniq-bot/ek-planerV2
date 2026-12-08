import {
  isOpeningObject,
  isFloorOpeningObject,
  isRoomObject,
  isStructureObject,
  isWallObject,
  type PlanObject,
} from "@/types/objects";
import {
  DEFAULT_CEILING_THICKNESS_MM,
  DEFAULT_FLOOR_TO_FLOOR_HEIGHT_MM,
  DEFAULT_FLOOR_SLAB_THICKNESS_MM,
  DEFAULT_SLAB_INSET_MM,
  type ProjectFloor,
} from "@/types/project";

export type FloorCreationMode = "duplicate" | "walls-only" | "slab-only";

function positiveOr(value: number | undefined, fallback: number): number {
  return Number.isFinite(value) && (value ?? 0) > 0 ? value as number : fallback;
}

/** Returns the level at the top of the source floor's walls (or its default wall height). */
export function getFloorElevationFromWallTop(
  floor: ProjectFloor,
  objects: PlanObject[],
  activeFloorId: string,
  fallbackWallHeightMm: number
): number {
  const wallTops = objects.flatMap((object) => {
    if (!isWallObject(object) || (object.floorId ?? activeFloorId) !== floor.id) return [];
    const top = object.elevationMm + object.height;
    return Number.isFinite(top) && top > 0 ? [top] : [];
  });
  const wallTopFromDatum = wallTops.length > 0
    ? Math.max(...wallTops)
    : positiveOr(floor.defaultCeilingHeightMm, fallbackWallHeightMm);
  return floor.elevationMm + wallTopFromDatum;
}

/** Wall-bearing levels derive their spacing from the tallest wall top.
 * Empty levels retain their configured spacing (including slab-only levels).
 */
export function syncFloorElevationsToWalls(
  floors: ProjectFloor[],
  objects: PlanObject[],
  activeFloorId: string
): ProjectFloor[] {
  const wallTops = new Map<string, number>();
  for (const object of objects) {
    if (!isWallObject(object)) continue;
    const top = object.elevationMm + object.height;
    if (!Number.isFinite(top) || top <= 0) continue;
    const floorId = object.floorId ?? activeFloorId;
    wallTops.set(floorId, Math.max(wallTops.get(floorId) ?? 0, top));
  }
  return recalculateFloorElevations(floors.map((floor) => ({
    ...floor,
    floorToFloorHeightMm: wallTops.get(floor.id) ?? floor.floorToFloorHeightMm,
  })));
}

/** Fills properties on older floor records and preserves their existing level spacing. */
export function normalizeFloorStack(
  floors: ProjectFloor[],
  fallbackCeilingHeightMm = 2700
): ProjectFloor[] {
  if (floors.length === 0) return [];

  let normalized = floors.map((floor) => ({
    ...floor,
    floorToFloorHeightMm: positiveOr(floor.floorToFloorHeightMm, DEFAULT_FLOOR_TO_FLOOR_HEIGHT_MM),
    defaultCeilingHeightMm: positiveOr(floor.defaultCeilingHeightMm, fallbackCeilingHeightMm),
    slabThicknessMm: positiveOr(floor.slabThicknessMm, DEFAULT_FLOOR_SLAB_THICKNESS_MM),
    ceilingThicknessMm: positiveOr(floor.ceilingThicknessMm, DEFAULT_CEILING_THICKNESS_MM),
    slabInsetMm: Number.isFinite(floor.slabInsetMm) && floor.slabInsetMm >= 0
      ? floor.slabInsetMm
      : DEFAULT_SLAB_INSET_MM,
  }));

  // Legacy projects stored elevations only. Link those floors in their current order and
  // turn the measured gaps into floor-to-floor heights so the migration is lossless.
  if (normalized.length > 1 && normalized.every((floor) => !floor.parentFloorId)) {
    const sorted = [...normalized].sort((a, b) => a.elevationMm - b.elevationMm);
    normalized = sorted.map((floor, index) => {
      const parent = sorted[index - 1];
      const next = sorted[index + 1];
      return {
        ...floor,
        parentFloorId: parent?.id,
        floorToFloorHeightMm: next && next.elevationMm > floor.elevationMm
          ? next.elevationMm - floor.elevationMm
          : floor.floorToFloorHeightMm,
      };
    });
  }

  return recalculateFloorElevations(normalized);
}

/** Recomputes every child elevation from its parent's floor-to-floor height. */
export function recalculateFloorElevations(floors: ProjectFloor[]): ProjectFloor[] {
  const floorIds = new Set(floors.map((floor) => floor.id));
  const result = floors.map((floor) => ({
    ...floor,
    parentFloorId: floor.parentFloorId && floorIds.has(floor.parentFloorId) && floor.parentFloorId !== floor.id
      ? floor.parentFloorId
      : undefined,
  }));
  const byId = new Map(result.map((floor) => [floor.id, floor]));
  const children = new Map<string, ProjectFloor[]>();
  for (const floor of result) {
    if (!floor.parentFloorId) continue;
    const siblings = children.get(floor.parentFloorId) ?? [];
    siblings.push(floor);
    children.set(floor.parentFloorId, siblings);
  }

  const visited = new Set<string>();
  const visit = (floor: ProjectFloor) => {
    if (visited.has(floor.id)) return;
    visited.add(floor.id);
    const floorChildren = children.get(floor.id) ?? [];
    floorChildren.sort((a, b) => a.elevationMm - b.elevationMm);
    for (const child of floorChildren) {
      if (visited.has(child.id)) {
        child.parentFloorId = undefined;
        continue;
      }
      child.elevationMm = floor.elevationMm + floor.floorToFloorHeightMm;
      visit(child);
    }
  };

  for (const floor of result) {
    if (!floor.parentFloorId) visit(floor);
  }
  // A malformed imported cycle has no root; detach its lowest floor and recover the chain.
  for (const floor of result) {
    if (!visited.has(floor.id)) {
      floor.parentFloorId = undefined;
      visit(floor);
    }
  }

  return result.map((floor) => byId.get(floor.id) ?? floor);
}

export function insertFloorAbove(
  floors: ProjectFloor[],
  sourceFloorId: string,
  newFloor: ProjectFloor
): ProjectFloor[] {
  const source = floors.find((floor) => floor.id === sourceFloorId);
  if (!source) return floors;
  const nextFloor = floors.find((floor) => floor.parentFloorId === sourceFloorId);
  const inserted = { ...newFloor, parentFloorId: sourceFloorId };
  const withReparentedChild = floors.map((floor) =>
    floor.id === nextFloor?.id ? { ...floor, parentFloorId: inserted.id } : floor
  );
  return recalculateFloorElevations([...withReparentedChild, inserted]);
}

/** Makes a new floor independent while preserving hosted openings on duplicated walls. */
export function cloneFloorObjects(
  objects: PlanObject[],
  sourceFloorId: string,
  targetFloorId: string,
  mode: FloorCreationMode,
  createId: () => string
): PlanObject[] {
  if (mode === "slab-only") return [];

  const sourceObjects = objects.filter((object) => object.floorId === sourceFloorId);
  const shouldCopy = (object: PlanObject) => {
    if (mode === "walls-only") return isWallObject(object);
    if (isFloorOpeningObject(object)) return !object.linkedStaircaseId;
    return isWallObject(object) || isRoomObject(object) || isOpeningObject(object) ||
      (isStructureObject(object) && object.type !== "line");
  };
  const objectsToCopy = sourceObjects.filter(shouldCopy);
  const ids = new Map(objectsToCopy.map((object) => [object.id, createId()]));

  return objectsToCopy.map((object) => {
    const copy = { ...object, id: ids.get(object.id)!, floorId: targetFloorId } as PlanObject;
    if (isOpeningObject(copy)) {
      copy.hostWallId = copy.hostWallId ? ids.get(copy.hostWallId) ?? null : null;
    }
    if (isFloorOpeningObject(copy) && copy.associatedElementId) {
      copy.associatedElementId = ids.get(copy.associatedElementId) ?? copy.associatedElementId;
    }
    return copy;
  });
}
