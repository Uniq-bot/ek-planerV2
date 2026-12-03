jest.mock("nanoid", () => ({ nanoid: () => "sample-test" }));

import { createGardenHouseProject, createStarterProject } from "./sampleProject";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";
import { wallOverlapError } from "@/lib/geometry/wallOverlap";
import { deriveSceneModel } from "@/lib/3d/sceneModel";
import { getFurnitureAssetById } from "@/lib/furniture/library";
import { getFloorTextureById } from "@/lib/floorTextures/catalog";

test("Garden Cottage survives serialization with valid outdoor assets, surfaces and hosted openings", () => {
  const project = ProjectDataSchema.parse(JSON.parse(JSON.stringify(createGardenHouseProject())));
  expect(new Set(project.objects.map((object) => object.id)).size).toBe(project.objects.length);
  expect(project.floors).toHaveLength(1);
  expect(project.objects.filter((object) => object.type === "bed")).toHaveLength(1);
  expect(project.objects.some((object) => object.type === "roof")).toBe(true);
  expect(wallOverlapError(project.objects, new Set(project.objects.map((object) => object.id)), project.activeFloorId)).toBeNull();
  const outdoor = project.objects.filter((object) => "assetId" in object && getFurnitureAssetById(object.assetId)?.category === "outdoor");
  expect(outdoor).toHaveLength(7);
  for (const object of project.objects) {
    if ("assetId" in object && object.assetId) expect(getFurnitureAssetById(object.assetId)).not.toBeNull();
    if ("floorTextureId" in object && object.floorTextureId) expect(getFloorTextureById(object.floorTextureId)).toBeDefined();
  }
  const scene = deriveSceneModel(project);
  expect(scene.rooms.filter((room) => room.floorSurfaceEnabled)).toHaveLength(3);
  expect(scene.exteriors).toHaveLength(7);
  expect(scene.diagnostics.filter((diagnostic) => !diagnostic.id.startsWith("duplicate-loop-floor:"))).toEqual([]);
});

test("Cedar House is a valid three-storey furnished home with no bathrooms", () => {
  const project = createStarterProject();
  expect(ProjectDataSchema.safeParse(project).success).toBe(true);
  expect(project.floors.map((floor) => floor.elevationMm)).toEqual([0, 3100, 6200]);
  expect(project.objects.filter((object) => object.type === "bed")).toHaveLength(4);
  expect(project.objects.some((object) => /bathroom/i.test(object.name))).toBe(false);
  expect(wallOverlapError(project.objects, new Set(project.objects.map((object) => object.id)), project.activeFloorId)).toBeNull();
  for (const floorId of ["floor-1", "floor-2"]) {
    expect(project.objects.some((object) => object.type === "floor-opening" && object.surface === "floor" && object.floorId === floorId)).toBe(true);
  }
  const scene = deriveSceneModel(project);
  // Low terrace parapets and the deliberately claimed terrace slab are expected.
  expect(scene.diagnostics.filter((diagnostic) => !diagnostic.id.startsWith("wall-below-ceiling:") && !diagnostic.id.startsWith("duplicate-loop-floor:"))).toEqual([]);
  expect(scene.rooms.filter((room) => room.floorSurfaceEnabled)).toHaveLength(10);
});
