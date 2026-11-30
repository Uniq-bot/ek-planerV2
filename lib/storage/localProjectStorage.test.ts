import type { ProjectData } from "@/types/project";
import { DEFAULT_LAYERS, DEFAULT_PROJECT_SETTINGS } from "@/types/project";
import { loadProjectFromLocalStorage, saveProjectToLocalStorage } from "./localProjectStorage";

describe("project height persistence", () => {
  const values = new Map<string, string>();
  const fakeLocalStorage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  };

  beforeEach(() => {
    values.clear();
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { localStorage: fakeLocalStorage },
    });
  });

  afterAll(() => {
    Reflect.deleteProperty(globalThis, "window");
  });

  test("keeps existing millimetre heights through save and reload", () => {
    const wall = {
      id: "wall-persisted-height",
      type: "wall" as const,
      name: "Tall wall",
      x: 0,
      y: 0,
      width: 3000,
      height: 3500,
      depth: 150,
      elevationMm: 0,
      rotation: 0,
      layerId: "walls",
      visible: true,
      locked: false,
      material: "concrete" as const,
    };
    const project: ProjectData = {
      id: "p-height-persistence",
      schemaVersion: 1,
      name: "Height persistence test",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      activeFloorId: "ground",
      floors: [{ id: "ground", name: "Ground Floor", elevationMm: 0, defaultCeilingHeightMm: 2700 }],
      layers: DEFAULT_LAYERS.map((layer) => ({ ...layer })),
      objects: [wall],
      settings: { ...DEFAULT_PROJECT_SETTINGS },
    };

    saveProjectToLocalStorage(project);
    const reloaded = loadProjectFromLocalStorage();

    expect(reloaded?.objects[0].height).toBe(3500);
  });
});
