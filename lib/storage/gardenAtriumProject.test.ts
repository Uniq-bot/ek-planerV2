jest.mock("nanoid", () => ({ nanoid: () => "atrium-test" }));

import { deriveSceneModel } from "@/lib/3d/sceneModel";
import { exteriorWorldOutline } from "@/lib/geometry/exterior";
import { pointInPolygon, rectanglePolygon } from "@/lib/geometry/floorOpening";
import { getWallEndpoints } from "@/lib/geometry/wall";
import { wallOverlapError } from "@/lib/geometry/wallOverlap";
import { getFurnitureAssetById } from "@/lib/furniture/library";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";
import type { RoofObject } from "@/types/objects";
import { createGardenAtriumProject } from "./gardenAtriumProject";

function freshProject() {
  return ProjectDataSchema.parse(JSON.parse(JSON.stringify(createGardenAtriumProject())));
}

test("the starter round-trips with unique editable elements and all openings valid", () => {
  const project = freshProject();
  expect(project.name).toBe("Garden Atrium House");
  expect(new Set(project.objects.map((object) => object.id)).size).toBe(project.objects.length);
  expect(wallOverlapError(project.objects, new Set(project.objects.map((object) => object.id)), project.activeFloorId)).toBeNull();
  const scene = deriveSceneModel(project);
  expect(scene.diagnostics.filter(({ id }) => !id.startsWith("duplicate-loop-floor:"))).toEqual([]);
  expect(scene.walls.flatMap((wall) => wall.openings)).toHaveLength(11);
  expect(scene.landscape.filter((item) => item.type === "tree")).toHaveLength(3);
  const lights = scene.furniture.filter((item) => item.type === "lamp");
  expect(lights).toHaveLength(7);
  expect(lights.every((item) => getFurnitureAssetById(item.assetId)?.fixtureLight)).toBe(true);
});

test("the mezzanine is a real half floor with a stair cut and an open double-height lounge", () => {
  const scene = deriveSceneModel(freshProject());
  const upper = scene.rooms.filter((room) => room.floorId === "floor-mezzanine" && room.floorSurfaceEnabled);
  expect(upper.map(({ id }) => id)).toEqual(["mezzanine-floor"]);
  expect(scene.loopFloors.filter((floor) => floor.floorId === "floor-mezzanine")).toHaveLength(0);
  expect(scene.structuralSlabs).toHaveLength(0);
  const mezzanine = upper[0];
  expect(mezzanine.widthMm / 8000).toBeCloseTo(0.49);
  const footprint = mezzanine.footprint ?? rectanglePolygon(
    mezzanine.xMm, mezzanine.yMm, mezzanine.widthMm, mezzanine.depthMm, 0);
  expect(pointInPolygon({ x: 5200, y: 2700 }, footprint)).toBe(false);
  expect(pointInPolygon({ x: 9200, y: 6200 }, footprint)).toBe(true);
  expect(scene.ceilingSurfaces).toHaveLength(1);
  const [ceiling] = scene.ceilingSurfaces;
  expect(ceiling).toMatchObject({ floorId: "floor-ground", undersideMm: 2850, footprint });
  const stairHole = scene.floorOpenings.find((hole) => hole.linkedStaircaseId === "oak-stair");
  expect(stairHole?.floorId).toBe("floor-mezzanine");
  expect(ceiling.holes).toEqual([stairHole?.points]);
});

test("both enclosed roof undersides land on the supporting walls, not through them", () => {
  const project = freshProject();
  const scene = deriveSceneModel(project);
  for (const [roofId, wallIds] of [
    ["roof-high", ["clerestory-front", "upper-east", "upper-rear", "atrium-upper-west"]],
    ["roof-wing", ["wing-front", "wing-west", "wing-rear", "wing-divider"]],
  ] as const) {
    const roof = scene.exteriors.find(({ object }) => object.id === roofId)!;
    const object = roof.object as RoofObject;
    expect(object.roofStyle).toBe("flat-concrete");
    expect(object.undersideColor).toBe("#F4F0E7");
    const roofBounds = exteriorWorldOutline(object);
    for (const id of wallIds) {
      const wall = scene.walls.find((candidate) => candidate.id === id)!;
      expect(wall.floorElevationMm + wall.elevationMm + wall.heightMm + wall.ceilingSlabEmbedMm)
        .toBe(roof.baseElevationMm - object.height);
      const planWall = project.objects.find((candidate) => candidate.id === id)!;
      if (planWall.type !== "wall") throw new Error("Missing roof support");
      const { start, end } = getWallEndpoints(planWall);
      for (const { x, y } of [start, end]) {
        expect(x).toBeGreaterThanOrEqual(Math.min(...roofBounds.map((p) => p.x)));
        expect(x).toBeLessThanOrEqual(Math.max(...roofBounds.map((p) => p.x)));
        expect(y).toBeGreaterThanOrEqual(Math.min(...roofBounds.map((p) => p.y)));
        expect(y).toBeLessThanOrEqual(Math.max(...roofBounds.map((p) => p.y)));
      }
    }
  }
});
