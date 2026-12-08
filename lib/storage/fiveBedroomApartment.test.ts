jest.mock("nanoid", () => ({ nanoid: () => "test-id" }));
import { deriveSceneModel } from "@/lib/3d/sceneModel";
import { electricalLinks, getElectricalPreview } from "@/lib/electrical/planning";
import { pointInPolygon } from "@/lib/geometry/floorOpening";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";
import { isFurnitureObject } from "@/types/objects";
import { createFiveBedroomApartment } from "./fiveBedroomApartment";

const plan = () => ProjectDataSchema.parse(JSON.parse(JSON.stringify(createFiveBedroomApartment())));

test("builds the traced silhouette, five bedrooms, three baths and terrace without dropped surfaces", () => {
  const p = plan();
  const scene = deriveSceneModel(p);
  expect(scene.rooms.filter((r) => r.id.startsWith("bedroom-"))).toHaveLength(5);
  expect(scene.rooms.filter((r) => r.id.endsWith("-bath"))).toHaveLength(3);
  expect(scene.rooms.every((r) => r.floorSurfaceEnabled)).toBe(true);
  expect(scene.rooms).toHaveLength(p.objects.filter((r) => r.type === "room").length);
  expect(scene.exteriors.map(({ object }) => object.id)).toContain("north-terrace");
  expect(scene.walls.flatMap((w) => w.openings)).toHaveLength(p.objects.filter((o) =>
    o.type === "door" || o.type === "window" || o.type === "opening" || o.type === "sliding-door").length);
  expect(new Set(p.objects.map(({ id }) => id)).size).toBe(p.objects.length);
  expect(scene.diagnostics.filter(({ id }) => /overlap|opening-|room-dimensions/.test(id))).toEqual([]);
  const beds = p.objects.filter(isFurnitureObject).filter((x) => x.type === "bed");
  expect(beds).toHaveLength(5);
  for (const room of scene.rooms.filter((r) => r.id.startsWith("bedroom-"))) {
    expect(beds.filter((bed) => pointInPolygon(bed, room.footprint!))).toHaveLength(1);
  }
});

test("every placed fixture has exactly one switch and turns off independently as a group", () => {
  const p = plan();
  const linked = electricalLinks(p.objects,p.activeFloorId);
  expect(new Set(linked.links.map(({control}) => control.id)).size).toBe(16);
  expect(linked.links).toHaveLength(p.objects.filter((o) => o.type === "light").length);
  const preview = getElectricalPreview(linked.links,new Set(["kitchen-switch"]));
  expect([...preview.switchedLights].sort()).toEqual(["kitchen-fixture-1","kitchen-fixture-2","kitchen-fixture-3"]);
  const scene = deriveSceneModel(p);
  expect(scene.electrical).toHaveLength(p.objects.filter((o) => o.layerId === "electrical").length);
});
