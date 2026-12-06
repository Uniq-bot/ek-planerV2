jest.mock("nanoid", () => ({ nanoid: () => "neighbor-id" }));
import { createNeighborBuilding } from "./siteContext";
import { createBlankProject } from "@/lib/storage/sampleProject";
import { defaultSunStudy, getStudySun } from "./sunStudy";
import { deriveSceneModel } from "./sceneModel";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";

const bounds = {minX: 0, maxX: 6, minY: 0, maxY: 3, minZ: -5, maxZ: 0};
test("places editable context outside the property and preserves the study in exported projects", () => {
  const project = createBlankProject("Site");
  const study = defaultSunStudy(new Date("2026-12-21T00:00:00Z"));
  project.settings.sunStudy = study;
  const block = createNeighborBuilding(project, bounds, "south", 9);
  expect(block.y + block.depth / 2).toBeLessThan(0);
  expect(block.floorId).toBe(project.activeFloorId);
  expect(block.locked).toBe(false);
  project.objects.push(block);
  const reopened = ProjectDataSchema.parse(JSON.parse(JSON.stringify(project)));
  expect(reopened.settings.sunStudy).toEqual(study);
  expect(reopened.objects[0]).toMatchObject({siteContext:true, height:9000, width:8000});
  const scene = deriveSceneModel(reopened);
  expect(scene.structures).toContainEqual(expect.objectContaining({id:block.id, heightMm:9000}));
  // A 9 m neighbor just south of this 5 m plot reaches across its near edge
  // at Kathmandu's winter noon, using the same ray direction as the renderer.
  const [,, northSouth] = getStudySun(study).direction;
  const [,up] = getStudySun(study).direction;
  expect((-(block.y + block.depth / 2) / 1000) - 9 * northSouth / up).toBeLessThan(-5);
});

test.each(["north", "east", "west"] as const)("adds a neighbor at the %s side without intersecting the site", side => {
  const block = createNeighborBuilding(createBlankProject("Site"), bounds, side, 6);
  if (side === "north") expect(block.y - block.depth/2).toBeGreaterThan(5000);
  if (side === "east") expect(block.x - block.width/2).toBeGreaterThan(6000);
  if (side === "west") expect(block.x + block.width/2).toBeLessThan(0);
});
