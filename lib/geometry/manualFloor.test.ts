import { deriveSceneModel } from "@/lib/3d/sceneModel";
import { getFloorSlabFootprints } from "@/lib/floors/stairPlacement";
import { createBlankProject } from "@/lib/storage/sampleProject";
import { usesAutomaticFloors } from "@/types/project";
import { fitFloorToWalls, floorBoxPoints, resolveFloorRegionParent } from "./floorFit";
import { roomFootprint } from "./floorOpening";
import { createFloorSurface, createWallFromEndpoints } from "./objectFactory";
import { computeWallTopology } from "./wallJoins";

jest.mock("nanoid", () => {
  let id = 0;
  return { nanoid: () => `manual-floor-${++id}` };
});

function enclosedPlan() {
  const project = createBlankProject();
  // L-shaped perimeter with a split north wall and a slightly angled west wall.
  const corners = [
    { x: 0, y: 0 }, { x: 1300, y: 0 }, { x: 9600, y: 0 },
    { x: 9600, y: 6450 }, { x: 5500, y: 6450 }, { x: 5500, y: 9300 }, { x: 80, y: 9300 },
  ];
  const walls = corners.map((point, i) =>
    createWallFromEndpoints(point, corners[(i + 1) % corners.length], project.settings)
  );
  const loops = computeWallTopology(walls).loops;
  expect(loops).toHaveLength(1);
  return { project: { ...project, objects: walls }, loops, corners };
}

test.each(["box", "pen"])("%s creates the only slab in a previously empty L-shaped enclosure", tool => {
  const { project, loops, corners } = enclosedPlan();
  const level = project.floors[0];
  expect(usesAutomaticFloors(level)).toBe(false);
  const empty = deriveSceneModel(project);
  expect(empty.walls).toHaveLength(7);
  expect(empty.rooms).toHaveLength(0);
  expect(empty.loopFloors).toHaveLength(0);
  expect(empty.structuralSlabs).toHaveLength(0);
  expect(getFloorSlabFootprints(project.objects, project.floors, level.id).get(level.id)).toEqual([]);

  const draft = tool === "box" ? floorBoxPoints(corners[0], { x: 9600, y: 9300 }) : corners;
  const points = fitFloorToWalls(draft, loops)!;
  expect(points).toHaveLength(6);
  const placement = resolveFloorRegionParent(points, [], new Map(), []);
  expect(placement.overlapsExistingSurface).toBe(false);
  expect(placement.parentId).toBeUndefined();
  const floor = createFloorSurface(points, level.id, "Oak", placement.parentId);
  const scene = deriveSceneModel({ ...project, objects: [...project.objects, floor] });
  expect(scene.rooms).toHaveLength(1);
  expect(scene.rooms[0]).toMatchObject({ id: floor.id, floorSurfaceEnabled: true, footprint: roomFootprint(floor) });
  expect(scene.loopFloors).toHaveLength(0);
  expect(resolveFloorRegionParent(points, [floor], new Map(), []).overlapsExistingSurface).toBe(true);
  expect(deriveSceneModel(project).loopFloors).toHaveLength(0);
});

test("an explicitly enabled automatic slab yields to a drawn floor and follows layer visibility", () => {
  const { project, loops } = enclosedPlan();
  const floors = [{ ...project.floors[0], autoWallLoopFloors: true }];
  const automatic = deriveSceneModel({ ...project, floors });
  expect(automatic.loopFloors).toHaveLength(1);
  const points = fitFloorToWalls(floorBoxPoints({ x: 0, y: 0 }, { x: 9600, y: 9300 }), loops)!;
  const placement = resolveFloorRegionParent(points, [], new Map(), automatic.loopFloors);
  expect(placement.overlapsExistingSurface).toBe(false);
  expect(placement.parentId).toBeUndefined();
  const floor = createFloorSurface(points, project.activeFloorId);
  const scene = deriveSceneModel({ ...project, floors, objects: [...project.objects, floor] });
  expect(scene.loopFloors).toHaveLength(0);
  expect(scene.rooms).toHaveLength(1);
  const layers = project.layers.map(layer => layer.id === "room-labels" ? { ...layer, visible: false } : layer);
  expect(deriveSceneModel({ ...project, floors, layers }).loopFloors).toHaveLength(0);
});
