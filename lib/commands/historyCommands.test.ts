import type { WallObject } from "@/types/objects";

jest.mock("nanoid", () => ({ nanoid: () => "test-command-id" }));

import { createUpdateFloorCommand, createUpdateObjectsCommand } from "./historyCommands";
import { useHistoryStore } from "@/store/historyStore";
import { useProjectStore } from "@/store/projectStore";

const testWall: WallObject = {
  id: "wall-height-test",
  type: "wall",
  name: "Wall",
  x: 0,
  y: 0,
  width: 3000,
  height: 2700,
  depth: 150,
  elevationMm: 0,
  rotation: 0,
  layerId: "walls",
  visible: true,
  locked: false,
  material: "concrete",
};

describe("height history commands", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    const project = useProjectStore.getState().project;
    useProjectStore.setState({
      project: {
        ...project,
        objects: [{ ...testWall }],
        floors: project.floors.map((floor, index) =>
          index === 0 ? { ...floor, defaultCeilingHeightMm: 2700 } : floor
        ),
      },
      saveStatus: "saved",
    });
    useHistoryStore.setState({ past: [], future: [] });
  });

  afterEach(() => {
    jest.clearAllTimers();
    jest.useRealTimers();
  });

  test("object height edits undo and redo through the shared project store", () => {
    const command = createUpdateObjectsCommand(
      [{ id: testWall.id, before: { height: 2700 }, after: { height: 3500 } }],
      "Set Wall height"
    );
    useHistoryStore.getState().executeCommand(command);
    expect(useProjectStore.getState().project.objects[0].height).toBe(3500);
    expect(useProjectStore.getState().saveStatus).toBe("unsaved");

    useHistoryStore.getState().undo();
    expect(useProjectStore.getState().project.objects[0].height).toBe(2700);

    useHistoryStore.getState().redo();
    expect(useProjectStore.getState().project.objects[0].height).toBe(3500);
    expect(useProjectStore.getState().project.objects[0].width).toBe(3000);
    expect(useProjectStore.getState().project.objects[0].depth).toBe(150);

    jest.advanceTimersByTime(450);
    expect(useProjectStore.getState().saveStatus).toBe("saved");
  });

  test("room ceiling defaults undo and redo on their existing floor record", () => {
    const floor = useProjectStore.getState().project.floors[0];
    const command = createUpdateFloorCommand(
      floor.id,
      { defaultCeilingHeightMm: 2700 },
      { defaultCeilingHeightMm: 3200 },
      "Set Ground Floor ceiling height"
    );
    useHistoryStore.getState().executeCommand(command);
    expect(useProjectStore.getState().project.floors[0].defaultCeilingHeightMm).toBe(3200);

    useHistoryStore.getState().undo();
    expect(useProjectStore.getState().project.floors[0].defaultCeilingHeightMm).toBe(2700);

    useHistoryStore.getState().redo();
    expect(useProjectStore.getState().project.floors[0].defaultCeilingHeightMm).toBe(3200);
  });
});
