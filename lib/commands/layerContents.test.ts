jest.mock("nanoid", () => ({ nanoid: () => "layer-test-id" }));

import { deriveSceneModel } from "@/lib/3d/sceneModel";
import { createBlankProject } from "@/lib/storage/sampleProject";
import { useEditorStore } from "@/store/editorStore";
import { useHistoryStore } from "@/store/historyStore";
import { useProjectStore } from "@/store/projectStore";
import type { FurnitureObject, OpeningObject, WallObject } from "@/types/objects";
import { createClearLayerContentsCommand, createUpdateLayerCommand } from "./historyCommands";

const layer = { id: "fixture-layer", name: "Fixtures", visible: true, locked: false, order: 0 };
const otherLayer = { ...layer, id: "other-layer", name: "Other", order: 1 };
const projectId = "layer-test-project";
const blank = createBlankProject();
const ground = blank.floors[0];
const upstairs = { ...ground, id: "upper-layer-test", name: "Upstairs", elevationMm: 3000 };
const layers = [layer, otherLayer];

function chair(id: string, floorId = ground.id, patch: Partial<FurnitureObject> = {}): FurnitureObject {
  return {
    id, floorId, type: "chair", name: id, x: 0, y: 0, width: 500, height: 800, depth: 450,
    rotation: 0, elevationMm: 0, layerId: layer.id, visible: true, locked: false,
    shape: "rectangle", color: "#555555", material: "wood", ...patch,
  };
}
const upstairsChair = chair("upstairs-chair", upstairs.id, { visible: false });
const lockedChair = chair("locked-chair", ground.id, { locked: true });
const unrelated = chair("untouched", ground.id, { layerId: otherLayer.id });
const wall: WallObject = {
  id: "fixture-wall", type: "wall", name: "Wall", x: 0, y: 0, width: 4000, height: 2700,
  depth: 150, rotation: 0, elevationMm: 0, layerId: layer.id, visible: true, locked: false,
  material: "concrete", floorId: ground.id,
};
const door: OpeningObject = {
  id: "other-door", type: "door", name: "Door", x: 0, y: 0, width: 900, height: 2100,
  depth: 150, rotation: 0, elevationMm: 0, layerId: otherLayer.id, visible: true, locked: false,
  hostWallId: wall.id, offsetFromWallCenter: 0, sillHeight: 0, doorSwing: "right-in", floorId: ground.id,
};

function setup(objects = [chair("ground-chair"), upstairsChair, lockedChair, unrelated, wall, door]) {
  useProjectStore.setState({ project: { ...blank, id: projectId, floors: [ground, upstairs], activeFloorId: ground.id, layers, objects } });
  useHistoryStore.getState().clearHistory();
  useEditorStore.setState({
    rightInspectorTab: "layers",
    selectedIds: ["ground-chair", unrelated.id],
    selectedIdsByFloor: {
      [`${projectId}:${ground.id}`]: ["ground-chair", unrelated.id],
      [`${projectId}:${upstairs.id}`]: [upstairsChair.id],
    },
  });
}

const read = () => useProjectStore.getState().project;

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

test("clearing removes unlocked objects on every floor and undo restores order and wall attachments", () => {
  setup();
  const originalIds = read().objects.map(({ id }) => id);
  const command = createClearLayerContentsCommand(layer.id);
  expect(command).not.toBeNull();
  useHistoryStore.getState().executeCommand(command!);
  expect(read().layers).toEqual(layers);
  expect(read().objects.map(({ id }) => id)).toEqual([lockedChair.id, unrelated.id, door.id]);
  expect(read().objects.find(({ id }) => id === door.id)).toMatchObject({ hostWallId: null });
  expect(useEditorStore.getState().selectedIds).toEqual([unrelated.id]);
  expect(useEditorStore.getState().selectedIdsByFloor[`${projectId}:${upstairs.id}`]).toEqual([]);
  expect(useEditorStore.getState().rightInspectorTab).toBe("layers");

  useHistoryStore.getState().undo();
  expect(read().objects.map(({ id }) => id)).toEqual(originalIds);
  expect(read().objects.find(({ id }) => id === door.id)).toMatchObject({ hostWallId: wall.id });
  expect(read().objects.find(({ id }) => id === upstairsChair.id)).toMatchObject({ floorId: upstairs.id, visible: false });
  useHistoryStore.getState().redo();
  expect(read().objects.map(({ id }) => id)).toEqual([lockedChair.id, unrelated.id, door.id]);
});

test("empty, locked, or missing layers do not produce a clear command", () => {
  setup([lockedChair]);
  expect(createClearLayerContentsCommand(layer.id)).toBeNull();
  expect(createClearLayerContentsCommand(otherLayer.id)).toBeNull();
  expect(createClearLayerContentsCommand("missing")).toBeNull();
  setup([chair("clearable-if-unlocked")]);
  useProjectStore.getState().patchLayer(layer.id, { locked: true });
  expect(createClearLayerContentsCommand(layer.id)).toBeNull();
  expect(read().objects).toHaveLength(1);
});

test("layer visibility hides all its objects in 3D without changing individual visibility", () => {
  const visibleUpstairs = chair("visible-upstairs-chair", upstairs.id);
  setup([chair("ground-chair"), visibleUpstairs, upstairsChair, lockedChair, unrelated]);
  const renderIds = () => deriveSceneModel(read()).furniture.map(({ id }) => id);
  expect(renderIds()).toEqual(expect.arrayContaining(["ground-chair", visibleUpstairs.id, lockedChair.id, unrelated.id]));
  useHistoryStore.getState().executeCommand(createUpdateLayerCommand(layer.id, { visible: true }, { visible: false }));
  expect(renderIds()).toEqual([unrelated.id]);
  expect(useEditorStore.getState().selectedIds).toEqual([unrelated.id]);
  expect(read().objects.find(({ id }) => id === visibleUpstairs.id)?.visible).toBe(true);
  useHistoryStore.getState().undo();
  expect(renderIds()).toContain(visibleUpstairs.id);
  expect(renderIds()).not.toContain(upstairsChair.id);
});
