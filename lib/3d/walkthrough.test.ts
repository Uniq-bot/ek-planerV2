jest.mock("nanoid", () => ({ nanoid: () => "walkthrough-test" }));
import type { SceneWall } from "./sceneModel";
import { deriveSceneModel } from "./sceneModel";
import { buildWalkLevel, buildWalkWorld, canWalkAt, moveWalkPosition, moveWalkWorld, walkWallBarriers, type WalkLevel } from "./walkthrough";
import { createGardenAtriumProject } from "@/lib/storage/gardenAtriumProject";

const wall: SceneWall = {
  id: "wall", floorId: "ground", name: "Wall", xMm: 0, yMm: 0, floorElevationMm: 0, elevationMm: 0,
  widthMm: 6000, depthMm: 200, heightMm: 2700, floorSlabEmbedMm: 150, ceilingSlabEmbedMm: 0,
  rotationRad: 0, material: "concrete", startConnected: false, endConnected: false, renderSegments: [],
  openings: [
    { id: "door", name: "Door", type: "door", doorSwing: "left-in", offsetFromWallCenterMm: 0,
      widthMm: 900, heightMm: 2100, sillFromFloorMm: 0, sillFromWallBaseMm: 0, wallDepthMm: 200 },
    { id: "window", name: "Window", type: "window", doorSwing: "left-in", offsetFromWallCenterMm: 1700,
      widthMm: 900, heightMm: 2300, sillFromFloorMm: 0, sillFromWallBaseMm: 0, wallDepthMm: 200 },
  ],
};

test("walks through open doors, not walls or full-height windows", () => {
  const level: WalkLevel = { elevationMm: 0, barriers: walkWallBarriers([wall], 0), surfaces: [], holes: [],
    requiresSurface: false, limits: { minX: -5000, minY: -5000, maxX: 5000, maxY: 5000 }, spawn: { x: 0, y: -900 } };
  expect(moveWalkPosition(level, level.spawn, 0, 1800).y).toBeGreaterThan(800);
  for (const x of [380, 900, 1700]) {
    expect(moveWalkPosition(level, { x, y: -900 }, 0, 1800).y).toBeLessThanOrEqual(-265);
  }
  expect(walkWallBarriers([wall], 3000)).toEqual([]);
});

test("diagonal motion slides along a wall", () => {
  const level: WalkLevel = { elevationMm: 0, barriers: walkWallBarriers([{ ...wall, openings: [] }], 0),
    surfaces: [], holes: [], requiresSurface: false,
    limits: { minX: -5000, minY: -5000, maxX: 5000, maxY: 5000 }, spawn: { x: 0, y: -500 } };
  const end = moveWalkPosition(level, level.spawn, 1000, 1200);
  expect(end.x).toBeCloseTo(1000);
  expect(end.y).toBeLessThanOrEqual(-265);
});

test("starts on the garden house mezzanine without walking into the atrium or through its stair cut", () => {
  const project = createGardenAtriumProject();
  const scene = deriveSceneModel(project);
  const level = buildWalkLevel(scene, "floor-mezzanine", 3000, 0, { x: 5200, y: 3500 });
  expect(canWalkAt(level, level.spawn)).toBe(true);
  expect(canWalkAt(level, { x: 5200, y: 3500 })).toBe(false);
  const opening = scene.floorOpenings.find((hole) => hole.linkedStaircaseId === "oak-stair")!;
  expect(canWalkAt(level, { x: opening.xMm, y: opening.yMm })).toBe(false);
});

test("climbs the Garden Atrium stairs to the mezzanine and walks back down", () => {
  const project = createGardenAtriumProject();
  const scene = deriveSceneModel(project);
  const world = buildWalkWorld(scene, project.floors);
  const start = { x: 9940, y: 1080, floorId: "floor-ground", elevationMm: 0 };
  let feet = start;
  for (let i = 0; i < 81; i++) feet = moveWalkWorld(world, feet, 0, 60);
  expect(feet).toMatchObject({ floorId: "floor-mezzanine", elevationMm: 3000 });
  expect(feet.y).toBeGreaterThan(5650);
  for (let i = 0; i < 82; i++) feet = moveWalkWorld(world, feet, 0, -60);
  expect(feet).toMatchObject({ floorId: "floor-ground", elevationMm: 0 });
  expect(feet.y).toBeLessThan(1180);
});

test("rejects side-entry into the middle of the stairs and stops at the atrium edge", () => {
  const project = createGardenAtriumProject();
  const world = buildWalkWorld(deriveSceneModel(project), project.floors);
  const side = moveWalkWorld(world, { x: 9050, y: 3200, floorId: "floor-ground", elevationMm: 0 }, 960, 0);
  expect(side.x).toBeLessThan(9500);
  expect(side.elevationMm).toBe(0);
  const edge = moveWalkWorld(world, { x: 8010, y: 6500, floorId: "floor-mezzanine", elevationMm: 3000 }, -2300, 0);
  expect(edge.x).toBeGreaterThan(7200);
  expect(edge.elevationMm).toBe(3000);
});

test("the live movement solver blocks a wall and glass but admits the same doorway gap", () => {
  const project = createGardenAtriumProject();
  project.floors = project.floors.slice(0, 1);
  const scene = deriveSceneModel(project);
  const world = buildWalkWorld({ ...scene, walls: [wall], structures: [] }, project.floors);
  const start = { x: 0, y: -700, floorId: project.floors[0].id, elevationMm: 0 };
  expect(moveWalkWorld(world, start, 0, 1500).y).toBeGreaterThan(750);
  expect(moveWalkWorld(world, { ...start, x: 1700 }, 0, 1500).y).toBeLessThanOrEqual(-265);
});

test.each(["straight-landings", "l-shaped", "u-shaped", "spiral", "helical"] as const)(
  "can step onto each modeled tread in a %s staircase",
  (stairShape) => {
    const project = createGardenAtriumProject();
    const scene = deriveSceneModel(project);
    const stair = { ...scene.structures.find((item) => item.type === "stairs")!, stairShape,
      widthMm: 4200, depthMm: 3200, stepCount: 18, spiralOuterRadiusMm: 1150, spiralInnerRadiusMm: 150,
      spiralTurns: 1.15, xMm: 0, yMm: 0, rotationRad: 0 };
    const world = buildWalkWorld({ ...scene, walls: [], rooms: [], loopFloors: [], structures: [stair] }, project.floors);
    const first18 = world.patches.slice(0, 18);
    const center = (polygon: Array<{ x: number; y: number }>) => ({
      x: polygon.reduce((sum, point) => sum + point.x, 0) / polygon.length,
      y: polygon.reduce((sum, point) => sum + point.y, 0) / polygon.length,
    });
    expect(first18).toHaveLength(18);
    let feet = { ...center(first18[0].polygon), floorId: project.floors[0].id, elevationMm: first18[0].elevationMm };
    for (const [index, patch] of first18.entries()) {
      const previous = first18[index - 1];
      const landing = previous && world.patches.slice(18).find((p) => Math.abs(p.elevationMm - previous.elevationMm) < 0.01);
      if (landing) {
        const midpoint = center(landing.polygon);
        feet = moveWalkWorld(world, feet, midpoint.x - feet.x, midpoint.y - feet.y);
      }
      const target = center(patch.polygon);
      feet = moveWalkWorld(world, feet, target.x - feet.x, target.y - feet.y);
      expect(feet.elevationMm).toBeCloseTo(patch.elevationMm, 4);
    }
  },
);
