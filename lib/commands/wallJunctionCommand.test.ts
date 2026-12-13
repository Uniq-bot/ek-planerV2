import type { WallObject } from "@/types/objects";
jest.mock("nanoid", () => ({ nanoid: () => "test-junction" }));
import { useHistoryStore } from "@/store/historyStore";
import { useProjectStore } from "@/store/projectStore";
import { createAddObjectsCommand } from "./historyCommands";
import { withWallJunctionSplits } from "./wallJunctionCommand";

test("drawing an X and splitting its pieces is a single undoable editor action", () => {
  jest.useFakeTimers();
  const store = useProjectStore.getState();
  const original = store.project;
  const floorId = original.activeFloorId;
  const first: WallObject = {
    id: "first", name: "First", type: "wall", layerId: "walls", floorId,
    x: 0, y: 0, width: 4000, depth: 150, rotation: 0, height: 2700,
    elevationMm: 0, visible: true, locked: false, material: "concrete",
  };
  const second: WallObject = { ...first, id: "cross", name: "Cross", width: 2000, rotation: 90 };
  try {
    store.setObjects([first]);
    useHistoryStore.getState().clearHistory();
    const readWalls = () => useProjectStore.getState().project.objects.filter((object) => object.type === "wall");
    useHistoryStore.getState().executeCommand(withWallJunctionSplits(createAddObjectsCommand([second]), [second.id]));
    expect(readWalls().map(({ id }) => id)).toEqual(["first", "first-split-2", "cross", "cross-split-2"]);
    expect(useHistoryStore.getState().past).toHaveLength(1);
    useHistoryStore.getState().undo();
    expect(readWalls()).toHaveLength(1);
    expect(readWalls()[0]).toMatchObject({ id: "first", width: 4000, x: 0, y: 0 });
    useHistoryStore.getState().redo();
    expect(readWalls().map(({ id }) => id)).toEqual(["first", "first-split-2", "cross", "cross-split-2"]);
  } finally {
    store.setProject(original);
    useHistoryStore.getState().clearHistory();
    jest.clearAllTimers();
    jest.useRealTimers();
  }
});
