jest.mock("nanoid", () => {
  let id = 0;
  return { nanoid: () => `area-test-${++id}` };
});

import { createRoomWithWalls, createFloorSurface } from "@/lib/geometry/objectFactory";
import { createBlankProject } from "@/lib/storage/sampleProject";
import { getFloorAreaSchedule } from "./areaSchedule";

test("named closed rooms use clear wall-face area, not their larger draft footprint", () => {
  const project = createBlankProject();
  const [floor] = project.floors;
  project.objects = createRoomWithWalls({ x: 0, y: 0 }, { x: 5500, y: 5000 }, project.settings, "Studio");
  const result = getFloorAreaSchedule(project, floor);
  expect(result.enclosed).toHaveLength(1);
  expect(result.enclosed[0].name).toBe("Studio");
  expect(result.netMm2).toBeCloseTo(5350 * 4850);
  expect(result.outlines).toHaveLength(0);
});

test("draft outlines are separate and manual slabs never inflate the total", () => {
  const project = createBlankProject();
  const [floor] = project.floors;
  const bounds = [{ x: 0, y: 0 }, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { x: 0, y: 3000 }];
  const [room] = createRoomWithWalls(bounds[0], bounds[2], project.settings, "Unfinished room");
  project.objects = [room, createFloorSurface(bounds, floor.id, "Main slab")];
  const result = getFloorAreaSchedule(project, floor);
  expect(result.netMm2).toBe(0);
  expect(result.outlines).toEqual([{ id: room.id, name: "Unfinished room", areaMm2: 12_000_000 }]);
});

test("each floor has an independent area calculation", () => {
  const project = createBlankProject();
  const [ground] = project.floors;
  const upper = { ...ground, id: "upper", name: "First Floor", elevationMm: 2900 };
  project.floors.push(upper);
  project.objects = createRoomWithWalls({ x: 0, y: 0 }, { x: 4000, y: 3000 }, project.settings, "Upper")
    .map((object) => ({ ...object, floorId: upper.id }));
  expect(getFloorAreaSchedule(project, ground).netMm2).toBe(0);
  expect(getFloorAreaSchedule(project, upper).netMm2).toBeCloseTo(3850 * 2850);
});
