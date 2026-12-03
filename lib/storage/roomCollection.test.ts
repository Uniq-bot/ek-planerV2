jest.mock("nanoid", () => ({ nanoid: () => "test-room-collection" }));

import { deriveSceneModel } from "@/lib/3d/sceneModel";
import { getFurnitureAssetById } from "@/lib/furniture/library";
import { getOpeningStyleById } from "@/lib/openings/styles";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";
import { createGalleryLoungeProject, createLinenBedroomProject } from "./sampleProject";
import { createInitialPlannerProject } from "./initialProject";

test.each([
  [createGalleryLoungeProject, "Gallery Lounge", "gallery-sofa"],
  [createLinenBedroomProject, "Linen & Oak Bedroom", "oak-platform-bed"],
] as const)("%s produces an editable, serializable plan with hosted openings", (createProject, name, centerAsset) => {
  const project = ProjectDataSchema.parse(JSON.parse(JSON.stringify(createProject())));
  const scene = deriveSceneModel(project);
  expect(project.name).toBe(name);
  expect(new Set(project.objects.map((object) => object.id)).size).toBe(project.objects.length);
  expect(scene.walls).toHaveLength(4);
  expect(scene.walls.flatMap((wall) => wall.openings)).toHaveLength(2);
  expect(scene.furniture.some((item) => item.assetId === centerAsset)).toBe(true);
  expect(scene.furniture.every((item) => getFurnitureAssetById(item.assetId))).toBe(true);
  const independent = createProject();
  independent.objects.splice(0);
  expect(createProject().objects.length).toBe(project.objects.length);
});

test("only Gallery Lounge uses near full-height black gallery glazing; Sunlit remains the first-run plan", () => {
  const galleryWindow = createGalleryLoungeProject().objects.find((object) => object.type === "window");
  expect(galleryWindow).toMatchObject({ styleId: "window-steel-gallery", height: 2530, sillHeight: 105 });
  expect(getOpeningStyleById("window-steel-gallery")?.frameColor).toBe("#252727");
  expect(createInitialPlannerProject().name).toBe("Sunlit Lounge");
});
