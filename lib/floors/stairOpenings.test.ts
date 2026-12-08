import type { PlanObject, RoomObject, StructureObject } from "@/types/objects";
import type { ProjectFloor } from "@/types/project";
import { deriveSceneModel } from "@/lib/3d/sceneModel";
import { getStairOpeningsForPlan, syncStaircaseOpenings } from "./stairOpenings";

function floor(id: string, elevationMm: number, parentFloorId?: string): ProjectFloor {
  return {
    id,
    name: id,
    elevationMm,
    floorToFloorHeightMm: 3000,
    defaultCeilingHeightMm: 2700,
    slabThicknessMm: 150,
    ceilingThicknessMm: 120,
    slabInsetMm: 0,
    parentFloorId,
  };
}

function slab(id: string, floorId: string): RoomObject {
  return {
    id,
    type: "room",
    name: id,
    x: 0,
    y: 0,
    width: 6000,
    depth: 5000,
    height: 2700,
    elevationMm: 0,
    rotation: 0,
    layerId: "room-labels",
    visible: true,
    locked: false,
    floorId,
    roomCategory: "hall",
    floorMaterial: "concrete",
    floorSurfaceEnabled: true,
    fillColor: "#cccccc",
    showArea: true,
  };
}

function stair(
  height: number,
  id = "stair-1",
  stairShape: StructureObject["stairShape"] = "straight",
  fromFloorId?: string,
  toFloorId?: string
): StructureObject {
  return {
    id,
    type: "stairs",
    name: "Main stair",
    x: 0,
    y: 0,
    width: 1200,
    depth: 1800,
    height,
    elevationMm: 0,
    rotation: 0,
    layerId: "walls",
    visible: true,
    locked: false,
    floorId: "ground",
    material: "concrete",
    stairShape,
    fromFloorId,
    toFloorId,
  };
}

describe("persisted staircase floor openings", () => {
  const floors = [floor("ground", 0), floor("first", 3000, "ground"), floor("second", 6000, "first")];

  test("creates stable clear openings only in intersected floors with a slab footprint", () => {
    const objects: PlanObject[] = [
      stair(6200, "stair-1", "straight", "ground", "second"),
      slab("room-first", "first"),
      slab("room-second", "second"),
    ];
    const firstSync = syncStaircaseOpenings(objects, floors, "ground");
    const openings = firstSync.filter((object) => object.type === "floor-opening");

    expect(openings).toHaveLength(2);
    expect(openings.map(({ floorId, surface }) => [floorId, surface])).toEqual([
      ["first", "floor"], ["second", "floor"],
    ]);
    expect(openings[0]).toMatchObject({
      id: "floor-opening:stair:stair-1:floor:first",
      width: 1394,
      depth: 2000,
      linkedStaircaseId: "stair-1",
      clearanceMm: 100,
    });
    expect(syncStaircaseOpenings(firstSync, floors, "ground")).toEqual(firstSync);
  });

  test("does not make holes in untouched floors or slabs the stairs do not reach", () => {
    const noUpperSlab = syncStaircaseOpenings([stair(6200)], floors, "ground");
    const shortStair = syncStaircaseOpenings([
      { ...stair(2700), fromFloorId: undefined },
      slab("room-first", "first"),
    ], [
      { ...floors[0], floorToFloorHeightMm: 2700 },
      ...floors.slice(1),
    ], "ground");

    expect(noUpperSlab.some((object) => object.type === "floor-opening")).toBe(false);
    expect(shortStair.some((object) => object.type === "floor-opening")).toBe(false);
  });

  test("does not cut a room outline that has no 3D floor surface", () => {
    const outline = { ...slab("outline-first", "first"), floorSurfaceEnabled: false };
    const synced = syncStaircaseOpenings([stair(3000, "outline-only"), outline], floors, "ground");
    expect(synced.filter((object) => object.type === "floor-opening")).toEqual([]);
  });

  test("keeps separate staircase openings on the same upper slab", () => {
    const secondStair = { ...stair(3000), id: "stair-2", x: 1500, name: "Second stair" };
    const synced = syncStaircaseOpenings([
      stair(3000),
      secondStair,
      slab("room-first", "first"),
    ], floors, "ground");
    const openings = synced.filter((object) => object.type === "floor-opening");

    expect(openings).toHaveLength(2);
    expect(openings.map((opening) => opening.linkedStaircaseId)).toEqual(["stair-1", "stair-2"]);
    expect(openings.every((opening) => opening.floorId === "first")).toBe(true);
  });

  test("cuts the rotated plan projection of a diagonal stair flight", () => {
    const diagonalFlight = {
      ...stair(3000, "diagonal-flight", "straight", "ground", "first"),
      width: 3000,
      depth: 900,
      x: 1200,
      y: -800,
      rotation: 35,
    };
    const synced = syncStaircaseOpenings([
      diagonalFlight,
      slab("room-first", "first"),
    ], floors, "ground");
    const opening = synced.find((object) =>
      object.type === "floor-opening" && object.floorId === "first"
    );

    expect(opening).toMatchObject({
      x: 1200,
      y: -800,
      width: 3185,
      depth: 1100,
      rotation: 35,
    });
  });

  test("applies persisted local opening offsets and rotation", () => {
    const linkedStair = {
      ...stair(3000, "adjusted-opening", "straight", "ground", "first"),
      x: 100,
      y: 200,
      rotation: 90,
      openingOffsetXmm: 300,
      openingOffsetYmm: 50,
      openingRotationDeg: 15,
    };
    const synced = syncStaircaseOpenings([linkedStair, slab("room-first", "first")], floors, "ground");
    const adjustedOpening = synced.find((object) => object.id === "floor-opening:stair:adjusted-opening:floor:first");
    expect(adjustedOpening?.x).toBeCloseTo(50, 8);
    expect(adjustedOpening?.y).toBe(500);
    expect(adjustedOpening?.rotation).toBe(105);
  });

  test("removing its linked stair removes the derived openings and restores the slab", () => {
    const created = syncStaircaseOpenings([
      stair(3000),
      slab("room-first", "first"),
    ], floors, "ground");
    const withoutStair = syncStaircaseOpenings(
      created.filter((object) => object.id !== "stair-1"),
      floors,
      "ground"
    );

    expect(created.some((object) => object.type === "floor-opening")).toBe(true);
    expect(withoutStair.some((object) => object.type === "floor-opening")).toBe(false);
  });

  test("cuts the correct slab and ceiling for every stair shape in a three-storey house", () => {
    const houseFloors = [
      floor("ground", 0),
      floor("first", 3000, "ground"),
      floor("second", 6000, "first"),
    ];
    const houseRooms = houseFloors.map((level) => ({
      ...slab(`room-${level.id}`, level.id),
      width: 20000,
      depth: 16000,
    }));
    const shapes: NonNullable<StructureObject["stairShape"]>[] = [
      "straight",
      "open-riser",
      "l-shaped",
      "u-shaped",
      "spiral",
      "helical",
      "floating",
      "ladder",
      "straight-landings",
    ];
    const houseStairs = shapes.flatMap((shape, index) => {
      const x = -6000 + (index % 3) * 6000;
      const y = -4500 + Math.floor(index / 3) * 4500;
      const lower = {
        ...stair(3000, `stair-${shape}-ground`, shape, "ground", "first"),
        x,
        y,
      };
      const upper = {
        ...stair(3000, `stair-${shape}-first`, shape, "first", "second"),
        floorId: "first",
        x,
        y,
      };
      return [lower, upper];
    });
    const synced = syncStaircaseOpenings(
      [...houseRooms, ...houseStairs],
      houseFloors,
      "ground"
    );
    const openings = synced.filter((object) => object.type === "floor-opening");
    const scene = deriveSceneModel({
      objects: synced,
      layers: [
        { id: "walls", name: "Walls", visible: true, locked: false, order: 0 },
        { id: "room-labels", name: "Rooms", visible: true, locked: false, order: 1 },
      ],
      floors: houseFloors,
      activeFloorId: "ground",
    });

    for (const shape of shapes) {
      const groundStairId = `stair-${shape}-ground`;
      const firstStairId = `stair-${shape}-first`;
      expect(openings).toEqual(expect.arrayContaining([
        expect.objectContaining({
          linkedStaircaseId: groundStairId,
          floorId: "first",
          surface: "floor",
        }),
        expect.objectContaining({
          linkedStaircaseId: firstStairId,
          floorId: "second",
          surface: "floor",
        }),
      ]));
    }
    // One cut per real slab. Its ceiling below shares the cut instead of
    // saving a duplicate ceiling opening that can drift out of sync.
    expect(openings).toHaveLength(shapes.length * 2);
    expect(scene.floorOpenings).toHaveLength(shapes.length * 2);
    for (const [upper, lower] of [["first", "ground"], ["second", "first"]]) {
      const cuts = scene.floorOpenings.filter((opening) => opening.floorId === upper);
      const underside = scene.ceilingSurfaces.find((surface) => surface.floorId === lower);
      expect(underside?.previewOnly).toBe(false);
      expect(underside?.holes).toHaveLength(shapes.length);
      expect(underside?.holes).toEqual(expect.arrayContaining(cuts.map((cut) => cut.points)));
    }
    expect(scene.diagnostics.filter((diagnostic) => diagnostic.id.startsWith("floor-opening-footprint:"))).toHaveLength(0);
  });

  test("uses the assigned floor rise when a stair has no explicit floor links", () => {
    const placedStair = {
      ...stair(2700, "default-rise", "straight", "ground"),
      fromFloorId: undefined,
      toFloorId: "",
    };
    const synced = syncStaircaseOpenings(
      [placedStair, slab("room-first", "first")],
      floors,
      "ground"
    );
    expect(synced).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: "floor-opening:stair:default-rise:floor:first",
        floorId: "first",
        surface: "floor",
      }),
    ]));
    const scene = deriveSceneModel({
      objects: synced,
      layers: [
        { id: "walls", name: "Walls", visible: true, locked: false, order: 0 },
        { id: "room-labels", name: "Rooms", visible: true, locked: false, order: 1 },
      ],
      floors,
      activeFloorId: "ground",
    });
    expect(scene.structures.find((item) => item.id === placedStair.id)?.heightMm).toBe(3000);
  });
});

describe("2D stair arrival openings", () => {
  const floors = [floor("ground", 0), floor("first", 3000, "ground"), floor("second", 6000, "first")];

  test("shows an arrival on an unfinished upper floor, but not the source or unrelated floor", () => {
    const objects = [stair(3000, "arrival", "straight", "ground", "first")];
    expect(getStairOpeningsForPlan(objects, floors, "first")).toEqual([
      expect.objectContaining({ linkedStaircaseId: "arrival", floorId: "first", surface: "floor" }),
    ]);
    expect(getStairOpeningsForPlan(objects, floors, "ground")).toEqual([]);
    expect(getStairOpeningsForPlan(objects, floors, "second")).toEqual([]);
    expect(getStairOpeningsForPlan([], floors, "first")).toEqual([]);
  });

  test("follows stair movement, rotated opening offsets, and shaped footprints", () => {
    const object = { ...stair(3000, "arrival", "l-shaped", "ground", "first"),
      x: 500, y: 600, rotation: 90, openingOffsetXmm: 100, openingOffsetYmm: 200, openingRotationDeg: 15 };
    const [opening] = getStairOpeningsForPlan([object], floors, "first");
    expect(opening.x).toBeCloseTo(300);
    expect(opening.y).toBeCloseTo(700);
    expect(opening.rotation).toBe(105);
    expect(opening.shape).toBe("polygon");
    expect(opening.polygonPoints?.length).toBeGreaterThan(4);
  });

  test("handles downward links and moving destination elevations", () => {
    const object = stair(3000, "arrival", "straight", "first", "ground");
    const raisedFloors = floors.map((level) => level.id === "first" ? { ...level, elevationMm: 3500 } : level);
    expect(getStairOpeningsForPlan([object], raisedFloors, "first")).toHaveLength(1);
    expect(getStairOpeningsForPlan([object], raisedFloors, "ground")).toEqual([]);
  });

  test("does not duplicate a persisted cut or display hidden or disabled stairs", () => {
    const object = stair(3000, "arrival", "straight", "ground", "first");
    const [opening] = getStairOpeningsForPlan([object], floors, "first");
    expect(getStairOpeningsForPlan([object, opening], floors, "first")).toEqual([opening]);
    expect(getStairOpeningsForPlan([{ ...object, visible: false }], floors, "first")).toEqual([]);
    expect(getStairOpeningsForPlan([{ ...object, openingAuto: false }], floors, "first")).toEqual([]);
  });
});
