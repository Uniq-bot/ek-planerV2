import type { OpeningObject, WallObject } from "@/types/objects";

jest.mock("nanoid", () => ({ nanoid: () => "test-wall-merge-id" }));

import { useEditorStore } from "@/store/editorStore";
import { useHistoryStore } from "@/store/historyStore";
import { useProjectStore } from "@/store/projectStore";
import { planWallMerge } from "@/lib/geometry/precisionDrag";
import { createDrawWallsCommand, createWallMergeCommand } from "./wallMergeCommand";

it.each([0, 180])("extends a matching drawn run at %i degrees without cutting walls or moving windows", (rotation) => {
  jest.useFakeTimers();
  const store = useProjectStore.getState();
  const original = store.project;
  const host: WallObject = {
    id: "host", name: "Wall", type: "wall", x: 2525, y: 0, width: 5050, depth: 150,
    height: 2700, elevationMm: 0, rotation: 0, material: "concrete",
    visible: true, locked: false, layerId: "walls", floorId: original.activeFloorId,
  };
  const window: OpeningObject = {
    ...host, id: "window", type: "window", hostWallId: host.id, offsetFromWallCenter: 0,
    doorSwing: "left-in", height: 1200, sillHeight: 900, width: 650, layerId: "openings",
  };
  const drawn = { ...host, id: "drawn", x: 5240, width: 6480, rotation };
  const objects = () => useProjectStore.getState().project.objects;
  const history = useHistoryStore.getState();
  try {
    store.setObjects([host, window]);
    history.clearHistory();
    const before = objects();
    history.executeCommand(createDrawWallsCommand([drawn], "Draw wall")!);
    expect(objects()).toHaveLength(2);
    expect(objects()[0]).toMatchObject({
      id: host.id, width: 8480, startPoint: { x: 0, y: 0 }, endPoint: { x: 8480, y: 0 },
    });
    expect(objects()[1]).toMatchObject({ hostWallId: host.id, x: window.x, y: window.y, offsetFromWallCenter: -1715 });
    expect(createDrawWallsCommand([drawn], "Draw wall")).toBeNull();
    const after = objects();
    history.undo();
    expect(objects()).toEqual(before);
    history.redo();
    expect(objects()).toEqual(after);
  } finally {
    store.setProject(original);
    history.clearHistory();
    jest.clearAllTimers();
    jest.useRealTimers();
  }
});

it("merges in one editor history step; undo and redo preserve the original host and unrelated objects", () => {
  jest.useFakeTimers();
  const store = useProjectStore.getState();
  const original = store.project;
  const activeFloorId = original.activeFloorId;
  const target: WallObject = {
    id: "target", name: "Target", type: "wall", x: 0, y: 0, depth: 200, width: 2000,
    height: 2700, elevationMm: 0, rotation: 0, material: "concrete",
    visible: true, locked: false, layerId: "walls", floorId: activeFloorId,
  };
  const source: WallObject = { ...target, id: "source", y: 1000 };
  const door: OpeningObject = {
    ...source, id: "door", type: "door", hostWallId: source.id, "offsetFromWallCenter": 0,
    doorSwing: "left-in", height: 2100, sillHeight: 0, width: 650, layerId: "openings",
  };
  const other = { ...target, id: "unrelated", y: 5000 };
  try {
    store.setObjects([target, source, door, other]);
    useHistoryStore.getState().clearHistory();
    const before = useProjectStore.getState().project;
    const result = planWallMerge(source, { x: 1500, y: 50 }, before.objects, activeFloorId, before.layers);
    if (result.kind !== "merge") throw new Error(`Expected merge, got ${result.kind}`);
    const get = (id: string) => useProjectStore.getState().project.objects.find((object) => object.id === id);
    useHistoryStore.getState().executeCommand(createWallMergeCommand(before, source, result));
    expect(useHistoryStore.getState().past).toHaveLength(1);
    expect(get(source.id)).toBeUndefined();
    expect(get(door.id)).toMatchObject({ hostWallId: target.id, x: 1500, y: 0 });
    expect(useEditorStore.getState().selectedIds).toEqual([target.id]);

    store.patchObjects([{ id: other.id, patch: { x: 100 } }], false);
    useHistoryStore.getState().undo();
    expect(get(source.id)).toMatchObject({ y: 1000, width: 2000 });
    expect(get(door.id)).toMatchObject({ hostWallId: source.id, x: 0, y: 1000 });
    expect(get(other.id)).toMatchObject({ x: 100 });

    useHistoryStore.getState().redo();
    expect(get(source.id)).toBeUndefined();
    expect(get(door.id)).toMatchObject({ hostWallId: target.id, x: 1500, y: 0 });
    expect(get(other.id)).toMatchObject({ x: 100 });
  } finally {
    store.setProject(original);
    useEditorStore.getState().setSelectedIds([]);
    useHistoryStore.getState().clearHistory();
    jest.clearAllTimers();
    jest.useRealTimers();
  }
});
