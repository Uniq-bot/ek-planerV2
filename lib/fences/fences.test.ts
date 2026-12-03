jest.mock("nanoid", () => ({ nanoid: () => "test-fence" }));

import { FENCE_CATALOG } from "./catalog";
import { createFence } from "./factory";
import { buildFenceParts, fenceLengthMm, fencePathFrame, fencePosts, fenceWorldPath } from "./geometry";
import { PlanObjectSchema, ProjectDataSchema } from "@/lib/validation/projectSchema";
import { createBlankProject, createGardenHouseProject } from "@/lib/storage/sampleProject";
import { deriveSceneModel } from "@/lib/3d/sceneModel";
import { createAddObjectsCommand, createUpdateObjectsCommand } from "@/lib/commands/historyCommands";
import { useProjectStore } from "@/store/projectStore";
import { useHistoryStore } from "@/store/historyStore";

const line = [{ x: 0, y: 0 }, { x: 4800, y: 0 }];

test("all catalog styles persist and generate finite nonempty geometry", () => {
  expect(new Set(FENCE_CATALOG.map((p) => p.id)).size).toBe(FENCE_CATALOG.length);
  for (const preset of FENCE_CATALOG) {
    const fence = createFence(preset.id, line, "floor-ground");
    expect(PlanObjectSchema.parse(JSON.parse(JSON.stringify(fence)))).toEqual(fence);
    const parts = buildFenceParts(fence);
    expect(parts.length).toBeGreaterThan(2);
    expect(parts.every((part) => [...part.position, ...part.size, part.yaw, part.roll ?? 0].every(Number.isFinite))).toBe(true);
    expect(parts.every((part) => part.size.every((size) => size > 0))).toBe(true);
  }
});

test("straight runs distribute posts evenly and closed paths share corner posts", () => {
  const fence = createFence("picket", line, "floor-ground");
  expect(fencePosts(fence)).toHaveLength(3);
  expect(fenceLengthMm(fence)).toBe(4800);
  const square = createFence("picket", [{x:0,y:0},{x:2000,y:0},{x:2000,y:2000},{x:0,y:2000}], "floor-ground", true);
  expect(fencePosts(square)).toHaveLength(4);
  expect(fenceLengthMm(square)).toBe(8000);
});

test("rotating, scaling, mirroring and reshaping preserve the path in world space", () => {
  const fence = createFence("picket", line, "floor-ground");
  const rotated = fenceWorldPath({ ...fence, rotation: 90 });
  expect(rotated[0].x).toBeCloseTo(2400);
  expect(rotated[0].y).toBeCloseTo(-2400);
  expect(fenceLengthMm({ ...fence, width: fence.width * 2 })).toBe(9600);
  expect(fenceWorldPath({ ...fence, flippedX: true })).toEqual([{x:4800,y:0},{x:0,y:0}]);
  const edited = [{x:100,y:200},{x:2000,y:500},{x:4000,y:3000}];
  const result = fenceWorldPath({ ...fence, ...fencePathFrame(edited) });
  result.forEach((point, i) => { expect(point.x).toBeCloseTo(edited[i].x); expect(point.y).toBeCloseTo(edited[i].y); });
});

test("gates open about their hinges while the two end posts stay fixed", () => {
  const fence = createFence("driveway-gate", line, "floor-ground");
  const closed = buildFenceParts(fence), open = buildFenceParts({ ...fence, gateOpenAngle: 90 });
  expect(open.slice(0, 2)).toEqual(closed.slice(0, 2));
  expect(closed.every((part) => Math.abs(part.position[2]) < 0.01)).toBe(true);
  expect(open.some((part) => Math.abs(part.position[2]) > 2)).toBe(true);
  expect(() => createFence("pedestrian-gate", [...line, {x:4800,y:1000}], "floor-ground")).toThrow();
  expect(() => createFence("picket", [line[0], line[0]], "floor-ground")).toThrow();
  expect(PlanObjectSchema.safeParse({ ...fence, height: 0 }).success).toBe(false);
});

test("fences participate in scene bounds, floor filtering and layer visibility", () => {
  const project = createBlankProject();
  const fence = createFence("security", [{x:10000,y:20000},{x:14000,y:20000}], project.activeFloorId);
  fence.elevationMm = 200;
  project.objects = [fence];
  let scene = deriveSceneModel(project);
  expect(scene.fences).toHaveLength(1);
  expect(scene.bounds.maxY).toBeGreaterThanOrEqual(2.4);
  expect(scene.bounds.maxX).toBeGreaterThanOrEqual(14);
  project.layers = project.layers.map((layer) => layer.id === "landscape" ? {...layer, visible:false} : layer);
  expect(deriveSceneModel(project).fences).toHaveLength(0);
  project.layers = project.layers.map((layer) => ({...layer, visible:true}));
  project.objects = [{...fence, floorId:"other"}];
  scene = deriveSceneModel(project);
  expect(scene.fences).toHaveLength(0);
});

test("Garden Cottage has a continuous boundary with separate pedestrian and driveway gates", () => {
  const project = ProjectDataSchema.parse(createGardenHouseProject());
  const fences = project.objects.filter((object) => object.type === "fence");
  expect(fences).toHaveLength(4);
  const endpoints = new Map<string, number>();
  for (const fence of fences) {
    const path = fenceWorldPath(fence);
    for (const p of [path[0], path[path.length - 1]]) {
      const key = `${Math.round(p.x)},${Math.round(p.y)}`;
      endpoints.set(key, (endpoints.get(key) ?? 0) + 1);
    }
  }
  expect([...endpoints.values()].every((count) => count === 2)).toBe(true);
});

test("add and edit fence commands support undo and redo", () => {
  useProjectStore.setState({ project: createBlankProject() });
  useHistoryStore.getState().clearHistory();
  const fence = createFence("picket", line, "floor-ground");
  useHistoryStore.getState().executeCommand(createAddObjectsCommand([fence]));
  useHistoryStore.getState().executeCommand(createUpdateObjectsCommand([{id:fence.id,before:{height:1000},after:{height:1600}}]));
  expect(useProjectStore.getState().project.objects[0].height).toBe(1600);
  useHistoryStore.getState().undo();
  expect(useProjectStore.getState().project.objects[0].height).toBe(1000);
  useHistoryStore.getState().undo();
  expect(useProjectStore.getState().project.objects).toHaveLength(0);
  useHistoryStore.getState().redo();
  expect(useProjectStore.getState().project.objects[0].type).toBe("fence");
  useHistoryStore.getState().clearHistory();
});
