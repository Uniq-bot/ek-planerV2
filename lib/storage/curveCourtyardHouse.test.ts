jest.mock("nanoid", () => ({ nanoid: () => "curve-house-test" }));
import { createCurveCourtyardHouse, CURVE_COURTYARD_HOUSE_NAME } from "./curveCourtyardHouse";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";
import { deriveSceneModel } from "@/lib/3d/sceneModel";
import { isFurnitureObject, isOpeningObject, isRoomObject, isWallObject } from "@/types/objects";
import { getWallArcLength, wallArcLengthFromOffset } from "@/lib/geometry/wallArc";
import { getObjectBoundingBox } from "@/lib/geometry/math";
import { roomFootprint } from "@/lib/geometry/floorOpening";

test("five furnished rooms, clear hall, columns, measurements, and hosted joins", () => {
  const project = createCurveCourtyardHouse();
  ProjectDataSchema.parse(project);
  expect(project.name).toBe(CURVE_COURTYARD_HOUSE_NAME);
  const roomTypes = project.objects.filter(isRoomObject).map(({roomCategory})=>roomCategory);
  expect(roomTypes.sort()).toEqual(["bathroom","bedroom","bedroom","hall","kitchen","living"]);
  const walls = project.objects.filter(isWallObject);
  const openings = project.objects.filter(isOpeningObject);
  expect(walls.filter((w)=>w.arcSagittaMm)).toHaveLength(3);
  expect(project.objects.filter(({type})=>type==="column")).toHaveLength(4);
  expect(project.objects.filter(isFurnitureObject).length).toBeGreaterThan(20);
  expect(project.objects.find(({id})=>id==="hall-clear-width")?.width).toBe(1475);
  const hall = roomFootprint(project.objects.filter(isRoomObject).find(({id})=>id==="entry-hall")!);
  const hallMin = Math.min(...hall.map(({y})=>y)), hallMax = Math.max(...hall.map(({y})=>y));
  expect(hallMax-hallMin).toBeCloseTo(1475);
  for (const item of project.objects.filter(isFurnitureObject)) {
    const box = getObjectBoundingBox(item);
    expect(box.maxY <= hallMin || box.minY >= hallMax).toBe(true);
  }
  for (const opening of openings) {
    const w = walls.find(({id})=>id===opening.hostWallId)!;
    expect(w).toBeDefined();
    expect(Math.abs(wallArcLengthFromOffset(w,opening.offsetFromWallCenter))+opening.width/2)
      .toBeLessThanOrEqual(getWallArcLength(w)/2 + 0.001);
  }
  const scene = deriveSceneModel(project);
  expect(scene.diagnostics).toEqual([]);
  expect(scene.rooms).toHaveLength(6);
  expect(scene.walls.filter((wall)=>wall.openings.length && wall.curved)).toHaveLength(3);
});
