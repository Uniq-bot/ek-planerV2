jest.mock("nanoid", () => {
  let id = 0;
  return { nanoid: () => `brief-${++id}` };
});

import { createBlankProject } from "@/lib/storage/sampleProject";
import { createRoomWithWalls } from "@/lib/geometry/objectFactory";
import { ProjectDataSchema } from "./projectSchema";

test("a saved brief keeps room targets and links even when names repeat", () => {
  const project = createBlankProject();
  project.settings.designBrief = {
    needs: "Two children", site: "North entry", interiors: "Reading lamps",
    rooms: ["east", "west"].map(id => ({ id, name: "Bedroom", area: 12, near: "Bath" })),
  };
  project.objects = createRoomWithWalls({ x: 0, y: 0 }, { x: 4000, y: 3000 }, project.settings, "Bedroom");
  const room = project.objects[0];
  if (room.type !== "room") throw new Error("Expected room");
  room.briefRoomId = "west";
  const reopened = ProjectDataSchema.parse(JSON.parse(JSON.stringify(project)));
  expect(reopened.settings.designBrief).toEqual(project.settings.designBrief);
  expect(reopened.objects[0]).toMatchObject({ briefRoomId: "west" });
});

test("projects without a design brief still load", () => {
  expect(ProjectDataSchema.parse(createBlankProject()).settings.designBrief).toBeUndefined();
});
