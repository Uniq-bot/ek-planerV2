import type { WallObject } from "@/types/objects";
jest.mock("nanoid", () => ({ nanoid: () => "test-junction" }));
import { useHistoryStore } from "@/store/historyStore";
import { useProjectStore } from "@/store/projectStore";
import { createDrawWallsCommand } from "./wallMergeCommand";
import { splitExistingWallAtJunctions } from "./wallJunctionCommand";
import { computeWallTopology } from "@/lib/geometry/wallJoins";

test("crossings render joined and stay whole until the user explicitly splits them", () => {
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
    useHistoryStore.getState().executeCommand(createDrawWallsCommand([second], "Draw cross")!);
    expect(readWalls().map(({ id, width }) => [id, width])).toEqual([["first", 4000], ["cross", 2000]]);
    const topology = computeWallTopology(readWalls());
    expect(topology.renderByWallId.get(first.id)?.subSegments).toHaveLength(2);
    useHistoryStore.getState().executeCommand(splitExistingWallAtJunctions(second.id)!);
    expect(readWalls().map(({ id }) => id)).toEqual(["first", "first-split-2", "cross", "cross-split-2"]);
    expect(useHistoryStore.getState().past).toHaveLength(2);
    useHistoryStore.getState().undo();
    expect(readWalls().map(({ id }) => id)).toEqual(["first", "cross"]);
    useHistoryStore.getState().undo();
    expect(readWalls()).toHaveLength(1);
    expect(readWalls()[0]).toMatchObject({ id: "first", width: 4000, x: 0, y: 0 });
    useHistoryStore.getState().redo();
    expect(readWalls().map(({ id }) => id)).toEqual(["first", "cross"]);
    useHistoryStore.getState().redo();
    expect(readWalls().map(({ id }) => id)).toEqual(["first", "first-split-2", "cross", "cross-split-2"]);
  } finally {
    store.setProject(original);
    useHistoryStore.getState().clearHistory();
    jest.clearAllTimers();
    jest.useRealTimers();
  }
});
