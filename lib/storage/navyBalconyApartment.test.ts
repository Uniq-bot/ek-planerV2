jest.mock("nanoid", () => ({ nanoid: () => "navy-apartment-test" }));

import { deriveSceneModel } from "@/lib/3d/sceneModel";
import { electricalLinks } from "@/lib/electrical/planning";
import { pointInPolygon } from "@/lib/geometry/floorOpening";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";
import { isFurnitureObject } from "@/types/objects";
import { createNavyBalconyApartment } from "./navyBalconyApartment";

const makePlan = () => ProjectDataSchema.parse(JSON.parse(JSON.stringify(createNavyBalconyApartment())));

test("keeps every traced floor area, window and door in the scene", () => {
  const project = makePlan();
  const scene = deriveSceneModel(project);
  expect(scene.diagnostics).toEqual([]);
  expect(scene.rooms).toHaveLength(project.objects.filter((object) => object.type === "room").length);
  expect(scene.rooms.filter((room) => room.id.startsWith("bedroom-"))).toHaveLength(5);
  expect(scene.rooms.filter((room) => room.id.endsWith("-bath"))).toHaveLength(3);
  expect(scene.walls.flatMap((w) => w.openings)).toHaveLength(project.objects.filter((object) =>
    object.type === "door" || object.type === "window" || object.type === "opening" || object.type === "sliding-door").length);
  expect(scene.exteriors.find(({object}) => object.id === "south-balcony")?.object.type).toBe("terrace");
});

test("matches reference-facing bed headboards and chairs", () => {
  const project = makePlan();
  const scene = deriveSceneModel(project);
  const furniture = project.objects.filter(isFurnitureObject);
  const beds = furniture.filter((object) => object.type === "bed");
  expect(beds.map((bed) => bed.rotation)).toEqual([0, 270, 0, 0, 270]);
  for (const room of scene.rooms.filter((r) => r.id.startsWith("bedroom-"))) {
    expect(beds.filter((bed) => pointInPolygon(bed,room.footprint!))).toHaveLength(1);
  }
  for (const [prefix,expected,count] of [["dining-west-",270,5],["dining-east-",90,5],["balcony-north-",0,3],["balcony-south-",180,3]] as const) {
    expect(furniture.filter(({id}) => id.startsWith(prefix)).map(({rotation}) => rotation)).toEqual(Array(count).fill(expected));
  }
  expect(electricalLinks(project.objects,project.activeFloorId).links).toHaveLength(13);
});
