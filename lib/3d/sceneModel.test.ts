import { fitFloorToWalls, floorFitsInside } from "@/lib/geometry/floorFit";
import { computeWallTopology } from "@/lib/geometry/wallJoins";
import { rectanglePolygon } from "@/lib/geometry/floorOpening";
import type { FloorOpeningObject, FurnitureObject, OpeningObject, RoomObject, WallObject } from "@/types/objects";
import type { Layer, ProjectFloor } from "@/types/project";
import { deriveSceneModel } from "./sceneModel";

jest.mock("three", () => {
  class MockBufferGeometry {
    attributes: Record<string, { array: number[] }> = {};
    setAttribute(name: string, attribute: { array: number[] }) {
      this.attributes[name] = attribute;
    }
    computeVertexNormals() {}
    computeBoundingBox() {}
    computeBoundingSphere() {}
    dispose() {}
  }
  class MockFloat32BufferAttribute {
    constructor(public array: number[]) {}
  }
  return {
    BufferGeometry: MockBufferGeometry,
    Float32BufferAttribute: MockFloat32BufferAttribute,
  };
});

import { createWallGeometry } from "./wallMesh";

const floors: ProjectFloor[] = [
  {
    id: "ground",
    name: "Ground Floor",
    elevationMm: 0,
    floorToFloorHeightMm: 3000,
    defaultCeilingHeightMm: 2700,
    slabThicknessMm: 150,
    ceilingThicknessMm: 120,
    slabInsetMm: 20,
  },
];

const automaticFloors = floors.map(floor => ({ ...floor, autoWallLoopFloors: true }));

const layers: Layer[] = [
  { id: "walls", name: "Walls", visible: true, locked: false, order: 0 },
  { id: "openings", name: "Openings", visible: true, locked: false, order: 1 },
  { id: "furniture", name: "Furniture", visible: true, locked: false, order: 2 },
];

function wall(height: number): WallObject {
  return {
    id: "wall-1",
    type: "wall",
    name: "Test Wall",
    x: 1500,
    y: 0,
    width: 3000,
    height,
    depth: 150,
    elevationMm: 0,
    rotation: 0,
    layerId: "walls",
    visible: true,
    locked: false,
    material: "drywall",
  };
}

function room(id: string, overrides: Partial<RoomObject> = {}): RoomObject {
  return {
    id,
    type: "room",
    name: id,
    x: 0,
    y: 0,
    width: 4000,
    depth: 3000,
    height: 0,
    elevationMm: 0,
    rotation: 0,
    layerId: "room-labels",
    visible: true,
    locked: false,
    roomCategory: "custom",
    floorMaterial: "wood",
    floorSurfaceEnabled: true,
    fillColor: "#D6B98C",
    showArea: true,
    ...overrides,
  };
}

function rectangleWalls(floorId?: string): WallObject[] {
  return [
    { ...wall(2700), id: "top", name: "Top", x: 0, y: -1000, width: 3000, rotation: 0, floorId },
    { ...wall(2700), id: "bottom", name: "Bottom", x: 0, y: 1000, width: 3000, rotation: 0, floorId },
    { ...wall(2700), id: "left", name: "Left", x: -1500, y: 0, width: 2000, rotation: 90, floorId },
    { ...wall(2700), id: "right", name: "Right", x: 1500, y: 0, width: 2000, rotation: 90, floorId },
  ];
}

const door: OpeningObject = {
  id: "door-1",
  type: "door",
  name: "Door",
  x: 1500,
  y: 0,
  width: 900,
  height: 2100,
  depth: 150,
  elevationMm: 0,
  rotation: 0,
  layerId: "openings",
  visible: true,
  locked: false,
  hostWallId: "wall-1",
  offsetFromWallCenter: 0,
  sillHeight: 0,
  doorSwing: "left-in",
};

const furniture: FurnitureObject = {
  id: "sofa-1",
  assetId: "sofa-single",
  type: "sofa",
  name: "Sofa",
  x: 800,
  y: 900,
  width: 2000,
  height: 850,
  depth: 900,
  elevationMm: 0,
  rotation: 0,
  layerId: "furniture",
  visible: true,
  locked: false,
  shape: "rectangle",
  material: "fabric",
  color: "#64748B",
};

describe("deriveSceneModel vertical dimensions", () => {
  test("uses stored wall, opening, and furniture heights without mutating project objects", () => {
    const sourceWall = wall(3500);
    const sourceObjects = [sourceWall, door, furniture];
    const before = structuredClone(sourceObjects);
    const scene = deriveSceneModel({
      objects: sourceObjects,
      layers,
      floors,
      activeFloorId: "ground",
    });

    expect(scene.walls[0].heightMm).toBe(3500);
    expect(scene.walls[0].openings[0].heightMm).toBe(2100);
    expect(scene.furniture[0].heightMm).toBe(850);
    expect(scene.furniture[0].assetId).toBe("sofa-single");

    const geometry = createWallGeometry(scene.walls[0]) as unknown as {
      attributes: { position: { array: number[] } };
    };
    const maxGeometryHeight = Math.max(
      ...geometry.attributes.position.array.filter((_, index) => index % 3 === 1)
    );
    expect(maxGeometryHeight).toBe(3.5);
    expect(sourceObjects).toEqual(before);
  });

  test("keeps a hosted opening within its wall after a height edit", () => {
    const tallerWindow: OpeningObject = {
      ...door,
      id: "window-1",
      type: "window",
      height: 2200,
      sillHeight: 900,
      elevationMm: 900,
    };
    const scene = deriveSceneModel({
      objects: [wall(2700), tallerWindow],
      layers,
      floors,
      activeFloorId: "ground",
    });

    expect(scene.walls[0].openings[0].heightMm).toBe(1800);
    expect(scene.walls[0].openings[0].sillFromWallBaseMm).toBe(900);
  });

  test.each(["door", "window", "sliding-door", "opening"] as const)(
    "preserves %s openings in topology-driven wall geometry",
    (type) => {
      const sourceOpening: OpeningObject = { ...door, type };
      const scene = deriveSceneModel({
        objects: [wall(2700), sourceOpening],
        layers,
        floors,
        activeFloorId: "ground",
      });
      const geometry = createWallGeometry(scene.walls[0]) as unknown as {
        attributes: { position: { array: number[] } };
      };
      const triangles = geometry.attributes.position.array;
      const openingInteriorTriangle = Array.from({ length: triangles.length / 9 }, (_, index) => {
        const triangle = triangles.slice(index * 9, index * 9 + 9);
        const centerX = (triangle[0] + triangle[3] + triangle[6]) / 3;
        const centerY = (triangle[1] + triangle[4] + triangle[7]) / 3;
        return Math.abs(centerX) < 0.1 && centerY > 0.1 && centerY < 2.0;
      }).some(Boolean);

      expect(scene.walls[0].openings[0].type).toBe(type);
      expect(openingInteriorTriangle).toBe(false);
    }
  );

  test("clips an opening near a wall endpoint and reports the project-data issue", () => {
    const endpointDoor: OpeningObject = {
      ...door,
      offsetFromWallCenter: 1300,
      width: 900,
    };
    const scene = deriveSceneModel({
      objects: [wall(2700), endpointDoor],
      layers,
      floors,
      activeFloorId: "ground",
    });

    expect(scene.walls[0].openings[0].widthMm).toBe(650);
    expect(scene.walls[0].openings[0].offsetFromWallCenterMm).toBe(1175);
    expect(scene.diagnostics.some((diagnostic) => diagnostic.id === "opening-bounds:door-1")).toBe(true);
  });

  test("reports detached and invalid-host openings without blocking the scene", () => {
    const detached = { ...door, id: "detached", hostWallId: null };
    const invalidHost = { ...door, id: "missing-host", hostWallId: "missing" };
    const scene = deriveSceneModel({
      objects: [wall(2700), detached, invalidHost],
      layers,
      floors,
      activeFloorId: "ground",
    });

    expect(scene.walls).toHaveLength(1);
    expect(scene.walls[0].openings).toHaveLength(0);
    expect(scene.diagnostics.map((diagnostic) => diagnostic.id)).toEqual(
      expect.arrayContaining(["opening-detached:detached", "opening-host:missing-host"])
    );
  });

  test("creates rotated room floors and ceilings at the floor-specific elevation", () => {
    const roomA = room("room-ground", { x: 1000, y: -500, rotation: 30, floorId: "ground" });
    const floor2: ProjectFloor = {
      id: "upper",
      name: "Upper",
      elevationMm: 3200,
      floorToFloorHeightMm: 3000,
      defaultCeilingHeightMm: 3000,
      slabThicknessMm: 150,
      ceilingThicknessMm: 120,
      slabInsetMm: 20,
      parentFloorId: "ground",
    };
    const roomB = room("room-upper", { floorId: "upper" });
    const scene = deriveSceneModel({
      objects: [roomA, roomB],
      layers,
      floors: [...floors, floor2],
      activeFloorId: "ground",
    });

    expect(scene.rooms).toHaveLength(2);
    expect(scene.rooms.find((item) => item.id === roomA.id)?.rotationRad).toBeCloseTo(Math.PI / 6);
    expect(scene.rooms.find((item) => item.id === roomA.id)?.ceilingElevationMm).toBe(2700);
    expect(scene.rooms.find((item) => item.id === roomB.id)?.ceilingElevationMm).toBe(6200);
    expect(scene.rooms.find((item) => item.id === roomA.id)?.hasSlabAbove).toBe(true);
    expect(scene.bounds.maxY).toBeGreaterThanOrEqual(6.2);
  });

  test("uses the enclosed wall faces for a room floor and ceiling, including hosted openings", () => {
    const testRoom = room("test-room", { width: 3000, depth: 2000 });
    const roomWalls = rectangleWalls();
    const testDoor: OpeningObject = { ...door, id: "room-door", hostWallId: "top" };
    const testWindow: OpeningObject = {
      ...door,
      id: "room-window",
      type: "window",
      hostWallId: "right",
      width: 1200,
      height: 1200,
      sillHeight: 900,
      elevationMm: 900,
    };
    const planObjects = [testRoom, ...roomWalls, testDoor, testWindow];
    const originalPlanObjects = structuredClone(planObjects);
    const scene = deriveSceneModel({
      objects: planObjects,
      layers,
      floors,
      activeFloorId: "ground",
    });

    const sceneRoom = scene.rooms[0];
    expect(scene.walls).toHaveLength(4);
    expect(sceneRoom.footprint).toHaveLength(4);
    expect(scene.loopFloors).toHaveLength(0);
    expect(Math.max(...sceneRoom.footprint!.map((point) => point.x)) -
      Math.min(...sceneRoom.footprint!.map((point) => point.x))).toBeCloseTo(2850);
    expect(Math.max(...sceneRoom.footprint!.map((point) => point.y)) -
      Math.min(...sceneRoom.footprint!.map((point) => point.y))).toBeCloseTo(1850);
    expect(scene.walls.find((item) => item.id === "top")?.openings[0].type).toBe("door");
    expect(scene.walls.find((item) => item.id === "right")?.openings[0]).toMatchObject({
      type: "window",
      sillFromWallBaseMm: 900,
      heightMm: 1200,
    });
    expect(sceneRoom.ceilingElevationMm).toBe(2700);
    expect(scene.walls.every((item) => item.floorSlabEmbedMm === 150)).toBe(true);
    expect(scene.walls.every((item) => item.ceilingSlabEmbedMm === 0)).toBe(true);
    expect(scene.ceilingSurfaces).toHaveLength(0);
    expect(planObjects).toEqual(originalPlanObjects);
  });

  test("keeps the enclosing loop slab and treats an inset room as a finish region", () => {
    const smallRoom = room("small-room", { width: 1000, depth: 800 });
    const scene = deriveSceneModel({
      objects: [smallRoom, ...rectangleWalls()],
      layers,
      floors: automaticFloors,
      activeFloorId: "ground",
    });

    expect(scene.rooms[0].footprint).toBeUndefined();
    expect(scene.rooms[0].widthMm).toBe(1000);
    expect(scene.rooms[0].depthMm).toBe(800);
    expect(scene.loopFloors).toHaveLength(1);
    expect(scene.rooms[0].floorRegionParentId).toBe(scene.loopFloors[0].id);
    expect(scene.loopFloors[0].points).toHaveLength(4);
  });

  test("creates a live slab-only level from the source footprint without adding rooms or walls", () => {
    const slabFloor: ProjectFloor = {
      ...floors[0],
      id: "slab-only",
      name: "Slab Level",
      elevationMm: 3000,
      parentFloorId: "ground",
      slabSourceFloorId: "ground",
    };
    const sourceWalls = rectangleWalls("ground");
    const scene = deriveSceneModel({
      objects: [...sourceWalls, room("source-room", { width: 3000, depth: 2000, floorId: "ground" })],
      layers,
      floors: [floors[0], slabFloor],
      activeFloorId: "slab-only",
      visibleFloorIds: ["slab-only"],
    });

    expect(scene.walls).toHaveLength(0);
    expect(scene.rooms).toHaveLength(0);
    expect(scene.loopFloors).toHaveLength(0);
    expect(scene.structuralSlabs.length).toBeGreaterThan(0);
    expect(scene.structuralSlabs.every((slab) => slab.floorId === "slab-only")).toBe(true);
    expect(scene.structuralSlabs.every((slab) => slab.floorElevationMm === 3000)).toBe(true);
    expect(scene.structuralSlabs[0].points).toHaveLength(4);
    expect(Math.max(...scene.structuralSlabs[0].points!.map((point) => point.x)) -
      Math.min(...scene.structuralSlabs[0].points!.map((point) => point.x))).toBeCloseTo(2850);
  });

  test("uses the upper floor slab as the lower floor ceiling when both floors are visible", () => {
    const upper: ProjectFloor = {
      ...floors[0],
      id: "upper",
      name: "Upper",
      elevationMm: 3000,
      parentFloorId: "ground",
    };
    const scene = deriveSceneModel({
      objects: [
        room("ground-room", { floorId: "ground" }),
        room("upper-room", { floorId: "upper" }),
      ],
      layers,
      floors: [floors[0], upper],
      activeFloorId: "ground",
      visibleFloorIds: ["ground", "upper"],
    });

    expect(scene.rooms.find((item) => item.floorId === "ground")?.hasSlabAbove).toBe(true);
    expect(scene.rooms.find((item) => item.floorId === "upper")?.hasSlabAbove).toBe(false);
  });

  test("shows the finish at the slab underside on every storey except the top", () => {
    const ground = { ...floors[0], ceilingTextureId: "warm-slats", ceilingThicknessMm: 400 };
    const middle = { ...floors[0], id: "middle", elevationMm: 3000, parentFloorId: ground.id,
      slabThicknessMm: 150, ceilingTextureId: "white-board-and-batten" };
    const top = { ...floors[0], id: "top-storey", elevationMm: 6000, parentFloorId: middle.id, slabThicknessMm: 220 };
    const objects = [
      room("ground-room", { floorId: ground.id }),
      room("middle-room", { floorId: middle.id, width: 3200 }),
      room("top-room", { floorId: top.id }),
    ];
    const derive = (visibleFloorIds?: string[]) => deriveSceneModel({
      objects, layers, floors: [ground, middle, top], activeFloorId: ground.id, visibleFloorIds,
    });
    expect(derive().ceilingSurfaces).toEqual([
      expect.objectContaining({ floorId: ground.id, undersideMm: 2850, textureId: "warm-slats", previewOnly: false }),
      expect.objectContaining({ floorId: middle.id, undersideMm: 5780, textureId: "white-board-and-batten", previewOnly: false }),
    ]);
    const [groundCeiling] = derive().ceilingSurfaces;
    expect(groundCeiling.visibleFromAbove).toBe(false);
    // Hiding the upper slab must keep the same ceiling, visible from the
    // standard elevated orbit camera. Reopening the slab shows its top finish.
    expect(derive([ground.id]).ceilingSurfaces).toEqual([{ ...groundCeiling, visibleFromAbove: true }]);
    expect(derive([ground.id, top.id]).ceilingSurfaces).toEqual([{ ...groundCeiling, visibleFromAbove: true }]);
    expect(derive([top.id]).ceilingSurfaces).toEqual([]);
    expect(derive().structuralSlabs).toEqual([]);
  });

  test("leaves an empty next storey with a flat ceiling preview but no second slab", () => {
    const upper = { ...automaticFloors[0], id: "upper", parentFloorId: "ground", elevationMm: 3000 };
    const scene = deriveSceneModel({
      objects: [room("ground-room", { floorId: "ground" })],
      layers, floors: [floors[0], upper], activeFloorId: "ground",
    });
    expect(scene.ceilingSurfaces).toEqual([
      expect.objectContaining({ floorId: "ground", undersideMm: 2850, previewOnly: true }),
    ]);
    expect(scene.structuralSlabs).toEqual([]);
  });

  test("extends full-height lower walls to meet the underside of the next floor slab", () => {
    const upper: ProjectFloor = {
      ...floors[0],
      id: "upper",
      name: "Upper",
      elevationMm: 3000,
      parentFloorId: "ground",
    };
    const scene = deriveSceneModel({
      objects: [
        ...rectangleWalls("ground"),
        room("ground-room", { floorId: "ground" }),
        ...rectangleWalls("upper"),
        room("upper-room", { floorId: "upper" }),
      ],
      layers,
      floors: [floors[0], upper],
      activeFloorId: "ground",
      visibleFloorIds: ["ground", "upper"],
    });
    const lowerWalls = scene.walls.filter((item) => item.floorId === "ground");

    expect(lowerWalls).toHaveLength(4);
    expect(lowerWalls.every((item) => item.ceilingSlabEmbedMm === 150)).toBe(true);
    expect(lowerWalls.every((item) =>
      item.floorElevationMm + item.elevationMm + item.heightMm + item.ceilingSlabEmbedMm ===
      upper.elevationMm - upper.slabThicknessMm
    )).toBe(true);
  });

  test("does not extend intentionally shorter walls up to an upper floor slab", () => {
    const upper: ProjectFloor = {
      ...floors[0],
      id: "upper",
      name: "Upper",
      elevationMm: 3000,
      parentFloorId: "ground",
    };
    const shortWall = { ...wall(1200), id: "short-wall", floorId: "ground" };
    const scene = deriveSceneModel({
      objects: [shortWall, room("ground-room", { floorId: "ground" }), room("upper-room", { floorId: "upper" })],
      layers,
      floors: [floors[0], upper],
      activeFloorId: "ground",
      visibleFloorIds: ["ground", "upper"],
    });

    expect(scene.walls.find((item) => item.id === shortWall.id)?.ceilingSlabEmbedMm).toBe(0);
  });

  test("keeps persisted floor openings scoped to their slab and links stair openings to the ceiling below", () => {
    const upper: ProjectFloor = {
      ...floors[0],
      id: "upper",
      name: "Upper",
      elevationMm: 3000,
      parentFloorId: "ground",
    };
    const stair: import("@/types/objects").StructureObject = {
      id: "stair-up",
      type: "stairs",
      name: "Stair",
      x: 0,
      y: 0,
      width: 1000,
      depth: 1600,
      height: 3000,
      elevationMm: 0,
      rotation: 0,
      layerId: "walls",
      visible: true,
      locked: false,
      floorId: "ground",
      material: "concrete",
    };
    const opening: FloorOpeningObject = {
      id: "stair-opening-upper",
      type: "floor-opening",
      name: "Stair opening",
      x: 0,
      y: 0,
      width: 1200,
      depth: 1800,
      height: 0,
      elevationMm: 3000,
      rotation: 0,
      layerId: "walls",
      visible: true,
      locked: true,
      floorId: "upper",
      openingType: "staircase",
      shape: "rectangle",
      linkedStaircaseId: stair.id,
      associatedElementId: stair.id,
    };
    const scene = deriveSceneModel({
      objects: [room("ground-room", { floorId: "ground" }), room("upper-room", { floorId: "upper" }), stair, opening],
      layers,
      floors: [floors[0], upper],
      activeFloorId: "ground",
    });

    expect(scene.floorOpenings).toHaveLength(1);
    expect(scene.floorOpenings[0]).toMatchObject({
      floorId: "upper",
      ceilingFloorId: "ground",
      linkedStaircaseId: "stair-up",
    });
    expect(scene.floorOpenings[0].points).toHaveLength(4);
    expect(scene.ceilingSurfaces[0].holes).toEqual([scene.floorOpenings[0].points]);
  });

  test("omits hidden floor openings from the 3D scene", () => {
    const opening: FloorOpeningObject = {
      id: "hidden-opening",
      type: "floor-opening",
      name: "Hidden opening",
      x: 0,
      y: 0,
      width: 1000,
      depth: 1000,
      height: 0,
      elevationMm: 0,
      rotation: 0,
      layerId: "walls",
      visible: false,
      locked: false,
      floorId: "ground",
      openingType: "general",
      shape: "rectangle",
    };
    const scene = deriveSceneModel({
      objects: [room("room"), opening],
      layers,
      floors,
      activeFloorId: "ground",
    });

    expect(scene.floorOpenings).toHaveLength(0);
  });

  test("omits floor openings when their layer is hidden", () => {
    const opening: FloorOpeningObject = {
      id: "layer-hidden-opening",
      type: "floor-opening",
      name: "Layer-hidden opening",
      x: 0,
      y: 0,
      width: 1000,
      depth: 1000,
      height: 0,
      elevationMm: 0,
      rotation: 0,
      layerId: "walls",
      visible: true,
      locked: false,
      floorId: "ground",
      openingType: "general",
      shape: "rectangle",
    };
    const hiddenWallsLayer = layers.map((layer) =>
      layer.id === "walls" ? { ...layer, visible: false } : layer
    );
    const scene = deriveSceneModel({
      objects: [room("room"), opening],
      layers: hiddenWallsLayer,
      floors,
      activeFloorId: "ground",
    });

    expect(scene.floorOpenings).toHaveLength(0);
  });

  test("uses enclosed wall loops when no room object supplies the floor", () => {
    const scene = deriveSceneModel({
      objects: rectangleWalls(),
      layers,
      floors: automaticFloors,
      activeFloorId: "ground",
    });

    expect(scene.loopFloors.length).toBeGreaterThan(0);
    expect(scene.loopFloors[0].floorElevationMm).toBe(0);
    expect(scene.loopFloors[0].ceilingElevationMm).toBe(2700);
  });

  test("leaves an atrium open inside closed upper walls and keeps a hand-drawn half slab", () => {
    const upper = { ...floors[0], id: "mezzanine", name: "Mezzanine",
      elevationMm: 3000, parentFloorId: "ground", autoWallLoopFloors: false };
    const walls = [...rectangleWalls("ground"), ...rectangleWalls(upper.id)];
    const input = { layers, floors: [automaticFloors[0], upper], activeFloorId: upper.id };
    const empty = deriveSceneModel({ ...input, objects: walls });
    expect(empty.loopFloors.map((loop) => loop.floorId)).toEqual(["ground"]);
    expect(empty.ceilingSurfaces).toHaveLength(0);
    expect(empty.walls.filter((wall) => wall.floorId === upper.id)).toHaveLength(4);

    const mezzanine = room("manual-half", { floorId: upper.id, x: 700, width: 1400, depth: 1700, manualFloor: true });
    const furnished = deriveSceneModel({ ...input, objects: [...walls, mezzanine] });
    expect(furnished.rooms.find((room) => room.id === mezzanine.id)).toMatchObject({
      floorSurfaceEnabled: true, widthMm: 1400,
    });
    expect(furnished.rooms.find((room) => room.id === mezzanine.id)?.floorRegionParentId).toBeUndefined();
    expect(furnished.ceilingSurfaces).toHaveLength(1);
    expect(furnished.ceilingSurfaces[0]).toMatchObject({ floorId: "ground", previewOnly: false });
  });

  test("uses one wall-derived footprint for explicit rooms and suppresses duplicate room surfaces", () => {
    const explicitRoom = room("room", { width: 3000, depth: 2000 });
    const duplicateRoom = room("room-copy", { width: 3000, depth: 2000 });
    const scene = deriveSceneModel({
      objects: [...rectangleWalls(), explicitRoom, duplicateRoom],
      layers,
      floors,
      activeFloorId: "ground",
    });

    expect(scene.rooms).toHaveLength(1);
    expect(scene.loopFloors).toHaveLength(0);
    expect(scene.diagnostics.map((diagnostic) => diagnostic.id)).toEqual(
      expect.arrayContaining(["duplicate-room-floor:room-copy"])
    );
    expect(scene.rooms[0].footprint).toHaveLength(4);
  });

  test("keeps ceiling height independent from wall height and diagnoses short walls", () => {
    const shortWall = { ...wall(2200), height: 2200 };
    const scene = deriveSceneModel({
      objects: [shortWall, room("room")],
      layers,
      floors,
      activeFloorId: "ground",
    });

    expect(scene.walls[0].heightMm).toBe(2200);
    expect(scene.rooms[0].ceilingElevationMm).toBe(2700);
    expect(scene.diagnostics.some((diagnostic) => diagnostic.id === "wall-below-ceiling:wall-1")).toBe(true);
  });

  test("keeps vertical end caps where a shorter connected wall cannot cover a taller wall", () => {
    const tallHorizontal = { ...wall(3500), id: "tall", width: 2000 };
    const shortVertical: WallObject = {
      ...wall(2500),
      id: "short",
      x: 1000,
      y: 1000,
      width: 2000,
      rotation: 90,
    };
    const scene = deriveSceneModel({
      objects: [tallHorizontal, shortVertical],
      layers,
      floors,
      activeFloorId: "ground",
    });

    expect(scene.walls.find((item) => item.id === "tall")?.endConnected).toBe(false);
    expect(scene.walls.find((item) => item.id === "short")?.startConnected).toBe(true);
  });

  test("skips invalid room and wall dimensions and reports diagnostics", () => {
    const invalidRoom = room("bad-room", { width: 0 });
    const invalidWall = { ...wall(2700), id: "bad-wall", depth: -100 };
    const scene = deriveSceneModel({
      objects: [invalidRoom, invalidWall],
      layers,
      floors,
      activeFloorId: "ground",
    });

    expect(scene.walls).toHaveLength(0);
    expect(scene.rooms).toHaveLength(0);
    expect(scene.diagnostics.map((diagnostic) => diagnostic.id)).toEqual(
      expect.arrayContaining(["wall-dimensions:bad-wall", "room-dimensions:bad-room"])
    );
  });

  test("passes the same asset ID, position, rotation, and dimensions into the 3D scene", () => {
    const placedFurniture: FurnitureObject = {
      ...furniture,
      id: "placed-sofa",
      assetId: "sofa-single",
      x: 1234,
      y: 567,
      width: 1550,
      depth: 760,
      height: 700,
      rotation: 37,
    };
    const scene = deriveSceneModel({
      objects: [placedFurniture],
      layers,
      floors,
      activeFloorId: "ground",
    });

    expect(scene.furniture[0]).toMatchObject({
      assetId: "sofa-single",
      xMm: 1234,
      yMm: 567,
      widthMm: 1550,
      depthMm: 760,
      heightMm: 700,
    });
    expect(scene.furniture[0].rotationRad).toBeCloseTo((37 * Math.PI) / 180);
  });

  test("passes each wall material assignment into the 3D scene", () => {
    const texturedWall: WallObject = {
      ...wall(2700),
      wallMaterial: {
        materialId: "finish-brick-1",
        textureAssetId: "brick-wall-09",
        scaleX: 2,
        scaleY: 1,
        roughness: 0.92,
        materialType: "brick",
      },
    };
    const scene = deriveSceneModel({
      objects: [texturedWall],
      layers,
      floors,
      activeFloorId: "ground",
    });

    expect(scene.walls[0].wallMaterial).toEqual(texturedWall.wallMaterial);
  });

  test("wall geometry UVs follow real wall width and height in metres", () => {
    const wideWall = { ...wall(2700), x: 2000, width: 4000 };
    const scene = deriveSceneModel({
      objects: [wideWall],
      layers,
      floors,
      activeFloorId: "ground",
    });
    const geometry = createWallGeometry(scene.walls[0]) as unknown as {
      attributes: { position: { array: number[] }; uv: { array: number[] } };
    };
    const uValues = geometry.attributes.uv.array.filter((_, index) => index % 2 === 0);
    const vValues = geometry.attributes.uv.array.filter((_, index) => index % 2 === 1);

    expect(geometry.attributes.uv.array).toHaveLength(
      (geometry.attributes.position.array.length / 3) * 2
    );
    expect(Math.max(...uValues) - Math.min(...uValues)).toBeCloseTo(4);
    expect(Math.max(...vValues)).toBeCloseTo(2.7);
  });
});

test("an existing room finish and walkthrough wall follow a new curved exterior", () => {
  const walls = rectangleWalls();
  const curved = walls.map((object) => object.id === "bottom" ? { ...object, arcSagittaMm: 1300 } : object);
  const finishedRoom = room("finished", {
    width: 3000,
    depth: 2000,
    polygonPoints: [{ x: -1500, y: -1000 }, { x: 1500, y: -1000 }, { x: 1500, y: 1000 }, { x: -1500, y: 1000 }],
    floorTextureId: "oak",
  });
  const derive = (objects: Array<WallObject | RoomObject>) =>
    deriveSceneModel({ objects, layers, floors: automaticFloors, activeFloorId: "ground" });
  const scene = derive([...curved, finishedRoom]);
  expect(scene.diagnostics).toEqual([]);
  expect(scene.rooms[0]).toMatchObject({ floorTextureId: "oak" });
  expect(scene.rooms[0].footprint?.some((point) => point.y > 2150)).toBe(true);
  const wallModel = scene.walls.find(({ id }) => id === "bottom")!;
  expect(wallModel.curved).toBe(true);
  expect(wallModel.renderSegments.some(({ endCenter }) => endCenter.y === 2300)).toBe(true);
  const geometry = createWallGeometry(wallModel);
  expect(geometry.attributes.position.array.some((value, i) => i % 3 === 2 && Math.abs(value) > 1.3)).toBe(true);
  const before = derive(walls).loopFloors[0];
  const after = derive(curved).loopFloors[0];
  expect(after.id).toBe(before.id);
  expect(after.points.some((point) => point.y > 2150)).toBe(true);
});

test("a separately drawn floor retains a custom curved texture boundary", () => {
  const points = [
    { x: -1500, y: -1000 }, { x: 1500, y: -1000 }, { x: 1450, y: 500 },
    { x: 800, y: 1000 }, { x: 0, y: 1200 }, { x: -800, y: 1000 }, { x: -1450, y: 500 },
  ];
  const scene = deriveSceneModel({
    objects: [room("custom-floor", { manualFloor: true, polygonPoints: points, floorTextureId: "tile" })],
    layers, floors, activeFloorId: "ground",
  });
  expect(scene.rooms[0]).toMatchObject({ footprint: points, floorTextureId: "tile" });
});

test("a flush manual floor bends with walls even when automatic floor creation is off", () => {
  const walls = rectangleWalls().map((object) => object.id === "bottom" ? { ...object, arcSagittaMm: 1000 } : object);
  const floor = room("hand-drawn", { width: 3000, depth: 2000, manualFloor: true, floorTextureId: "tile" });
  const derive = (objects: Array<WallObject | RoomObject>, autoWallLoopFloors: boolean) =>
    deriveSceneModel({ objects, layers, floors: [{ ...floors[0], autoWallLoopFloors }], activeFloorId: "ground" });
  for (const auto of [true, false]) {
    const scene = derive([...walls, floor], auto);
    expect(scene.diagnostics).toEqual([]);
    expect(scene.loopFloors).toHaveLength(0);
    expect(scene.rooms[0].floorTextureId).toBe("tile");
    expect(scene.rooms[0].footprint?.some((point) => point.y > 1850)).toBe(true);
  }
  const open = derive([walls[1], floor], false);
  expect(open.rooms[0].footprint?.some((point) => point.y >= 2000)).toBe(true);
  const inset = derive([walls[1], { ...floor, width: 1000, depth: 1000 }], false);
  expect(inset.rooms[0].footprint).toBeUndefined();
});

test("a rectangular finish is clipped to its bowed perimeter even where another wall crosses it", () => {
  const walls = rectangleWalls().map((object) => object.id === "right"
    ? { ...object, arcSagittaMm: -1000 } : object);
  const finish = room("floor-after-curving", {
    x: 500, width: 4000, depth: 2000, manualFloor: true, floorTextureId: "tile",
  });
  const crossing = { ...wall(2700), id: "neighbor-curve", x: 100, y: -1600, arcSagittaMm: 1000 };
  const scene = deriveSceneModel({
    objects: [...walls, crossing, finish], layers,
    floors: [{ ...floors[0], autoWallLoopFloors: false }], activeFloorId: "ground",
  });
  const points = scene.rooms[0].footprint!;
  expect(points.some((point) => point.x > 2300)).toBe(true);
  expect(points.every((point) => point.x < 1800 || Math.abs(point.y) < 900)).toBe(true);
});

test("neighboring rooms with overlapping draft rectangles stop at opposite divider faces", () => {
  const scene = deriveSceneModel({
    objects: [
      ...rectangleWalls(), { ...wall(2700), id: "divider", x: 0, width: 2000, rotation: 90 },
      room("west", { x: -750, width: 1600, depth: 2000 }),
      room("east", { x: 750, width: 1600, depth: 2000 }),
    ],
    layers, floors, activeFloorId: "ground",
  });
  expect(scene.rooms).toHaveLength(2);
  expect(Math.max(...scene.rooms[0].footprint!.map(point => point.x))).toBeCloseTo(-75);
  expect(Math.min(...scene.rooms[1].footprint!.map(point => point.x))).toBeCloseTo(75);
  expect(scene.loopFloors).toHaveLength(0);
});

test("a flush manual slab follows straight wall faces with automatic floors off", () => {
  const scene = deriveSceneModel({
    objects: [...rectangleWalls(), room("finish", { manualFloor: true, width: 3000, depth: 2000 })],
    layers, floors: floors.map(floor => ({ ...floor, autoWallLoopFloors: false })), activeFloorId: "ground",
  });
  expect(Math.max(...scene.rooms[0].footprint!.map(point => point.x))).toBeCloseTo(1425);
  expect(scene.loopFloors).toHaveLength(0);
});

test("a partial finish at a wall stays visible and leaves the rest of the automatic floor intact", () => {
  const walls = rectangleWalls();
  const finish = room("flush", { manualFloor: true, x: -712.5, width: 1425, depth: 1850 });
  const scene = deriveSceneModel({ objects: [...walls, finish], layers, floors: automaticFloors, activeFloorId: "ground" });
  expect(scene.loopFloors).toHaveLength(1);
  expect(scene.rooms[0].floorRegionParentId).toBe(scene.loopFloors[0].id);
  expect(scene.diagnostics).toEqual([]);
});

test("a fitted floor inside a bowed wall replaces the whole automatic slab without duplication", () => {
  const walls = rectangleWalls().map(w => w.id === "bottom" ? { ...w, arcSagittaMm: 520 } : w);
  const loops = computeWallTopology(walls).loops;
  const outline = fitFloorToWalls(rectanglePolygon(0, 0, 5000, 5000), loops)!;
  expect(outline.length).toBeGreaterThan(4);
  const finish = room("flush", { manualFloor: true, polygonPoints: outline });
  const scene = deriveSceneModel({ objects: [...walls, finish], layers, floors: automaticFloors, activeFloorId: "ground" });
  expect(scene.loopFloors).toHaveLength(0);
  expect(scene.rooms).toHaveLength(1);
  expect(floorFitsInside(scene.rooms[0].footprint!, loops[0].innerPolygon)).toBe(true);
});
