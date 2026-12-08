import type { FurnitureObject, OpeningObject, PlanObject, RoomObject, WallObject } from "@/types/objects";
import type { ProjectFloor } from "@/types/project";
import {
  cloneFloorObjects,
  insertFloorAbove,
  normalizeFloorStack,
  recalculateFloorElevations,
  syncFloorElevationsToWalls,
} from "./floorStacking";

function floor(
  id: string,
  elevationMm: number,
  floorToFloorHeightMm = 3000,
  parentFloorId?: string
): ProjectFloor {
  return {
    id,
    name: id,
    elevationMm,
    floorToFloorHeightMm,
    defaultCeilingHeightMm: 2700,
    slabThicknessMm: 150,
    ceilingThicknessMm: 120,
    slabInsetMm: 20,
    parentFloorId,
  };
}

function wall(id: string): WallObject {
  return {
    id,
    type: "wall",
    name: id,
    x: 0,
    y: 0,
    width: 3000,
    depth: 150,
    height: 2700,
    elevationMm: 0,
    rotation: 0,
    layerId: "walls",
    visible: true,
    locked: false,
    floorId: "ground",
    material: "concrete",
  };
}

const room: RoomObject = {
  id: "room-ground",
  type: "room",
  name: "Living room",
  x: 1000,
  y: 1000,
  width: 4000,
  depth: 3000,
  height: 2700,
  elevationMm: 0,
  rotation: 0,
  layerId: "room-labels",
  visible: true,
  locked: false,
  floorId: "ground",
  roomCategory: "living",
  floorMaterial: "wood",
  fillColor: "#F8FAFC",
  showArea: true,
};

const opening: OpeningObject = {
  id: "door-ground",
  type: "door",
  name: "Entry door",
  x: 1500,
  y: 0,
  width: 900,
  depth: 150,
  height: 2100,
  elevationMm: 0,
  rotation: 0,
  layerId: "openings",
  visible: true,
  locked: false,
  floorId: "ground",
  hostWallId: "wall-ground",
  offsetFromWallCenter: 0,
  sillHeight: 0,
  doorSwing: "left-in",
};

const furniture: FurnitureObject = {
  id: "sofa-ground",
  type: "sofa",
  name: "Sofa",
  x: 1000,
  y: 1200,
  width: 2000,
  depth: 900,
  height: 850,
  elevationMm: 0,
  rotation: 0,
  layerId: "furniture",
  visible: true,
  locked: false,
  floorId: "ground",
  shape: "rectangle",
  material: "fabric",
  color: "#777777",
};

describe("floor stacking", () => {
  test("migrates old elevations into a linked stack without moving levels", () => {
    const migrated = normalizeFloorStack([
      floor("ground", 0),
      floor("first", 3200),
      floor("second", 6500),
    ]);

    expect(migrated.map((item) => item.elevationMm)).toEqual([0, 3200, 6500]);
    expect(migrated.map((item) => item.parentFloorId)).toEqual([undefined, "ground", "first"]);
    expect(migrated[0].floorToFloorHeightMm).toBe(3200);
    expect(migrated[1].floorToFloorHeightMm).toBe(3300);
  });

  test("defaults missing legacy slab inset values to a flush perimeter", () => {
    const legacyFloor = { ...floor("ground", 0), slabInsetMm: undefined as unknown as number };
    expect(normalizeFloorStack([legacyFloor])[0].slabInsetMm).toBe(0);
  });

  test("recalculates every linked level after a lower floor height changes", () => {
    const updated = recalculateFloorElevations([
      floor("ground", 0, 3200),
      floor("first", 3000, 3100, "ground"),
      floor("second", 6000, 3000, "first"),
    ]);

    expect(updated.map((item) => item.elevationMm)).toEqual([0, 3200, 6300]);
  });

  test("inserts above a selected floor and keeps its previous child stacked above", () => {
    const inserted = insertFloorAbove(
      [floor("ground", 0), floor("first", 3000, 3100, "ground")],
      "ground",
      floor("mezzanine", 3000)
    );

    expect(inserted.find((item) => item.id === "mezzanine")).toMatchObject({
      elevationMm: 3000,
      parentFloorId: "ground",
    });
    expect(inserted.find((item) => item.id === "first")).toMatchObject({
      elevationMm: 6000,
      parentFloorId: "mezzanine",
    });
  });

  test("duplicates architectural objects with fresh IDs and remapped hosted openings", () => {
    const wallObject = wall("wall-ground");
    const source: PlanObject[] = [wallObject, room, opening, furniture];
    let nextId = 0;
    const createId = () => `copy-${++nextId}`;
    const duplicated = cloneFloorObjects(source, "ground", "first", "duplicate", createId);

    expect(duplicated).toHaveLength(3);
    expect(duplicated.every((item) => item.floorId === "first")).toBe(true);
    expect(new Set(duplicated.map((item) => item.id)).size).toBe(3);
    const copiedWall = duplicated.find((item) => item.type === "wall");
    const copiedOpening = duplicated.find((item) => item.type === "door");
    expect(copiedWall?.id).not.toBe(wallObject.id);
    expect(copiedOpening?.type === "door" ? copiedOpening.hostWallId : null).toBe(copiedWall?.id);
  });

  test("walls-only omits rooms and contents while slab-only creates no plan objects", () => {
    const source: PlanObject[] = [wall("wall-ground"), room, opening, furniture];
    let nextId = 0;
    const createId = () => `copy-${++nextId}`;
    expect(cloneFloorObjects(source, "ground", "walls", "walls-only", createId).map((item) => item.type))
      .toEqual(["wall"]);
    expect(cloneFloorObjects(source, "ground", "slab", "slab-only", createId)).toEqual([]);
  });
});

describe("wall-driven floor elevations", () => {
  const floors = [floor("ground", 100), floor("first", 3100, 3000, "ground"), floor("second", 6100, 3000, "first")];

  test("uses the tallest wall top and cascades through upper levels", () => {
    const objects = [wall("short"), { ...wall("tall"), height: 3200, elevationMm: 200 },
      { ...wall("upper"), floorId: "first", height: 2800 }];
    const updated = syncFloorElevationsToWalls(floors, objects, "ground");
    expect(updated.map((item) => item.elevationMm)).toEqual([100, 3500, 6300]);
    expect(floors.map((item) => item.elevationMm)).toEqual([100, 3100, 6100]);
    objects[1].height = 2500;
    expect(syncFloorElevationsToWalls(updated, objects, "ground").map((item) => item.elevationMm))
      .toEqual([100, 2800, 5600]);
  });

  test("retains configured spacing for empty levels and resolves legacy wall floors", () => {
    expect(syncFloorElevationsToWalls(floors, [{ ...wall("legacy"), floorId: undefined, height: 4000 }], "ground")
      .map((item) => item.elevationMm)).toEqual([100, 4100, 7100]);
  });
});
