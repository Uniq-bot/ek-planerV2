import type { PlanObject, StairDesignValues, StructureObject, WallObject } from "@/types/objects";
import { DEFAULT_LAYERS, type ProjectFloor } from "@/types/project";
import { stairDragPose, getFloorSlabFootprints, resolveExistingStairPlacement, resolveStairPlacement, type StairPlacementSettings } from "./stairPlacement";

const floors: ProjectFloor[] = [
  { id: "ground", name: "Ground", elevationMm: 0, floorToFloorHeightMm: 3000, defaultCeilingHeightMm: 2700, slabThicknessMm: 150, ceilingThicknessMm: 120, slabInsetMm: 0 },
  { id: "first", name: "First", elevationMm: 3000, floorToFloorHeightMm: 3000, defaultCeilingHeightMm: 2700, slabThicknessMm: 150, ceilingThicknessMm: 120, slabInsetMm: 0 },
];

function room(id: string, floorId: string): PlanObject {
  return {
    id, type: "room", name: id, x: 0, y: 0, width: 10000, depth: 10000,
    height: 2700, elevationMm: 0, rotation: 0, layerId: "room-labels",
    visible: true, locked: false, floorId, roomCategory: "hall",
    floorMaterial: "concrete", floorSurfaceEnabled: true, fillColor: "#ccc", showArea: true,
  };
}

function wall(): WallObject {
  return {
    id: "wall-near", type: "wall", name: "North wall", x: 0, y: 0,
    width: 5000, depth: 200, height: 2700, elevationMm: 0, rotation: 0,
    layerId: "walls", visible: true, locked: false, floorId: "ground", material: "concrete",
  };
}

function config(overrides: Partial<StairPlacementSettings> = {}): StairPlacementSettings {
  const values: StairDesignValues = {
    stairShape: "straight", stepCount: 12, stepDepthMm: 240, landingCount: 0,
    widthMm: 2000, depthMm: 1000, fromFloorId: "ground", toFloorId: "first",
    openingAuto: true, openingClearanceMm: 100,
  };
  return {
    ...values, wallAlignmentAuto: true, wallAlignmentMode: "auto",
    wallSnapDistanceMm: 700, wallClearanceMm: 80, ...overrides,
  };
}

function place(point: { x: number; y: number }, settings: StairPlacementSettings, objects: PlanObject[]) {
  const slabFootprints = getFloorSlabFootprints(objects, floors, "ground");
  return resolveStairPlacement(
    point, settings, objects.filter((object): object is WallObject => object.type === "wall"),
    objects, floors, "ground", slabFootprints
  );
}

describe("intelligent stair placement", () => {
  test("snaps to the nearest left wall while preserving the requested clearance", () => {
    const objects = [room("ground-room", "ground"), room("first-room", "first"), wall()];
    const result = place({ x: 0, y: 600 }, config(), objects);
    expect(result.wallSnap).toMatchObject({ wallId: "wall-near", side: "left" });
    expect(result.x).toBe(0);
    expect(result.y).toBe(680);
    expect(result.valid).toBe(true);
  });

  test("snaps to the right when the cursor is on that side of the wall", () => {
    const objects = [room("ground-room", "ground"), room("first-room", "first"), wall()];
    const result = place({ x: 0, y: -600 }, config(), objects);
    expect(result.wallSnap).toMatchObject({ wallId: "wall-near", side: "right" });
    expect(result.y).toBe(-680);
  });

  test("keeps free placement when there is no suitable wall in snap range", () => {
    const objects = [room("ground-room", "ground"), room("first-room", "first"), wall()];
    const result = place({ x: 0, y: 2500 }, config({ wallSnapDistanceMm: 100 }), objects);
    expect(result.wallSnap).toBeNull();
    expect(result.y).toBe(2500);
    expect(result.valid).toBe(true);
  });

  test("rejects a footprint or opening that falls outside the connected slab", () => {
    const objects = [room("ground-room", "ground"), room("first-room", "first")];
    const result = place({ x: 4600, y: 0 }, config({ wallAlignmentAuto: false }), objects);
    expect(result.valid).toBe(false);
    expect(result.warnings.some((warning) => warning.includes("boundary"))).toBe(true);
  });

  test("reports a headroom and structural opening conflict in the preview", () => {
    const beam: PlanObject = {
      id: "beam-first", type: "beam", name: "Ceiling beam", x: 0, y: 0,
      width: 500, depth: 200, height: 250, elevationMm: 2600, rotation: 0,
      layerId: "walls", visible: true, locked: false, floorId: "first", material: "steel",
    };
    const objects = [room("ground-room", "ground"), room("first-room", "first"), beam];
    const result = place({ x: 0, y: 0 }, config({ wallAlignmentAuto: false, headroomClearanceMm: 3500 }), objects);
    expect(result.warnings.some((warning) => warning.includes("headroom"))).toBe(true);
    expect(result.warnings.some((warning) => warning.includes("Opening clearance"))).toBe(true);
  });
});

test("validates an edited stair against actual slabs, including an out-of-slab edit", () => {
  const slabs: PlanObject[] = [room("ground", "ground"), room("first", "first")]
    .map((object) => ({ ...object, floorSurfaceEnabled: true, manualFloor: true }));
  const stair: StructureObject = {
    id: "stair", type: "stairs", name: "Stair", x: 0, y: 0, width: 1800, depth: 1100,
    height: 3000, elevationMm: 0, rotation: 0, layerId: "walls", visible: true, locked: false,
    floorId: "ground", fromFloorId: "ground", toFloorId: "first", openingAuto: true, material: "wood",
    stairShape: "straight", stepCount: 14, stepDepthMm: 240, landingCount: 0, openingClearanceMm: 100,
  };
  const check = (candidate: StructureObject) => resolveExistingStairPlacement(
    candidate, [...slabs, stair], floors, "ground", DEFAULT_LAYERS
  );
  expect(check(stair).valid).toBe(true);
  expect(check({ ...stair, x: 18000 }).valid).toBe(false);
  expect(check({ ...stair, x: 18000 }).openingWithinSlab).toBe(false);
});

test.each([[2000, 1000, 0], [-2000, 1000, 180], [1000, 2000, 90], [1000, -2000, 270]])(
  "drag to (%i, %i) preserves heading %i and wall clearance", (x, y, rotation) => {
    const pose = stairDragPose({ x: 0, y: 0 }, { x, y });
    expect(pose).toEqual({ widthMm: 2000, depthMm: 1000, rotationDeg: rotation });
    const result = place({ x: 0, y: 800 }, config(pose), [wall()]);
    expect(result.rotation).toBe(rotation);
    expect(result.y).toBe(rotation % 180 ? 1180 : 680);
    expect(Math.min(...result.footprint.map(point => point.y))).toBeGreaterThanOrEqual(179.999);
  }
);

test("curved walls block stairs on the bend, not the empty chord", () => {
  const arc = { ...wall(), arcSagittaMm: 1800 };
  const objects = [room("ground-room", "ground"), room("first-room", "first"), arc];
  const clear = place({ x: 0, y: 0 }, config(), objects);
  expect(clear.wallSnap).toBeNull();
  expect(clear.valid).toBe(true);
  const blocked = place({ x: 0, y: 1800 }, config(), objects);
  expect(blocked.valid).toBe(false);
  expect(blocked.warnings.join(" ")).toMatch(/intersects a wall/);
});

test("an inherited slab uses the upper floor inset when checking landing clearance", () => {
  const levels = [floors[0], { ...floors[1], slabSourceFloorId: "ground", slabInsetMm: 450 }];
  const objects = [room("ground-room", "ground")];
  const slabs = getFloorSlabFootprints(objects, levels, "ground");
  const result = resolveStairPlacement({ x: 3700, y: 0 }, config(), [], objects, levels, "ground", slabs);
  expect(result.openingWithinSlab).toBe(false);
});
