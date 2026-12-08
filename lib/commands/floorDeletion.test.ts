import type { FloorOpeningObject, StructureObject, WallObject } from "@/types/objects";
import type { ProjectFloor } from "@/types/project";

jest.mock("nanoid", () => ({ nanoid: () => "test-id" }));

import { createDeleteFloorCommand } from "./historyCommands";
import { planFloorDeletion } from "@/lib/floors/floorDeletion";
import { createBlankProject } from "@/lib/storage/sampleProject";
import { useProjectStore } from "@/store/projectStore";
import { useEditorStore } from "@/store/editorStore";
import { useHistoryStore } from "@/store/historyStore";

function projectWithThreeStoreys() {
  const project = createBlankProject();
  const ground = { ...project.floors[0], floorToFloorHeightMm: 2700 };
  const middle: ProjectFloor = { ...ground, name: "Middle", id: "middle", elevationMm: 2700, parentFloorId: ground.id };
  const top: ProjectFloor = { ...middle, name: "Top", id: "top", elevationMm: 5400, parentFloorId: middle.id, slabSourceFloorId: middle.id };
  const wall: WallObject = {
    id: "middle-wall", name: "Middle wall", type: "wall", material: "concrete", layerId: "walls", floorId: middle.id,
    x: 0, y: 0, width: 3000, depth: 200, height: 2700, elevationMm: 0, rotation: 0, visible: true, locked: false,
  };
  const topWall = { ...wall, id: "top-wall", floorId: top.id };
  const stair: StructureObject = {
    ...wall, id: "up", type: "stairs", floorId: ground.id, fromFloorId: ground.id, toFloorId: middle.id,
    depth: 900, openingAuto: false,
  };
  const cut: FloorOpeningObject = {
    ...wall, id: "manual-cut", type: "floor-opening", floorId: top.id,
    openingType: "general", shape: "rectangle", associatedElementId: stair.id,
  };
  return { ...project, activeFloorId: middle.id, floors: [ground, middle, top], objects: [wall, topWall, stair, cut] };
}

describe("delete floor", () => {
  beforeEach(() => { jest.useFakeTimers(); useHistoryStore.getState().clearHistory(); });
  afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

  test("deletes the selected storey, shifts higher storeys, cleans links, and restores everything on Undo", () => {
    const project = projectWithThreeStoreys();
    const [ground, middle, top] = project.floors;
    useProjectStore.getState().setProject(project);
    useEditorStore.getState().setSelectedIds(["middle-wall"]);
    const command = createDeleteFloorCommand(middle.id)!;
    const info = planFloorDeletion(project, middle.id);
    expect(info).toMatchObject({ objectCount: 1, linkedStairCount: 1, affectsStack: true, affectsInheritedSlabs: true });
    useHistoryStore.getState().executeCommand(command);
    const deleted = useProjectStore.getState().project;
    expect(deleted.activeFloorId).toBe(ground.id);
    expect(deleted.floors.map((floor) => floor.id)).toEqual([ground.id, top.id]);
    expect(deleted.floors[1]).toMatchObject({ parentFloorId: ground.id, elevationMm: 2700, slabSourceFloorId: undefined });
    expect(deleted.objects.map((item) => item.id)).toEqual(["top-wall", "manual-cut"]);
    expect(deleted.objects[1]).toMatchObject({ associatedElementId: undefined });
    expect(useEditorStore.getState().selectedIds).toEqual([]);

    useProjectStore.getState().renameProject("Independent rename");
    useHistoryStore.getState().undo();
    const restored = useProjectStore.getState().project;
    expect(restored.name).toBe("Independent rename");
    expect(restored.activeFloorId).toBe(middle.id);
    expect(restored.floors[2]).toMatchObject({ parentFloorId: middle.id, elevationMm: 5400, slabSourceFloorId: middle.id });
    expect(restored.objects.map((item) => item.id)).toEqual(["middle-wall", "top-wall", "up", "manual-cut"]);
    expect(restored.objects[3]).toMatchObject({ associatedElementId: "up" });
    expect(useEditorStore.getState().selectedIds).toEqual(["middle-wall"]);
    useHistoryStore.getState().redo();
    expect(useProjectStore.getState().project.floors.map((floor) => floor.id)).toEqual([ground.id, top.id]);
  });

  test("protects the only floor and moves the next floor to the original datum when deleting the base", () => {
    const blank = createBlankProject();
    useProjectStore.getState().setProject(blank);
    expect(createDeleteFloorCommand(blank.activeFloorId)).toBeNull();
    const project = projectWithThreeStoreys();
    const ground = project.floors[0];
    useProjectStore.getState().setProject({ ...project, activeFloorId: ground.id });
    useHistoryStore.getState().executeCommand(createDeleteFloorCommand(ground.id)!);
    expect(useProjectStore.getState().project.floors[0]).toMatchObject({ id: "middle", elevationMm: 0, parentFloorId: undefined });
  });
});
