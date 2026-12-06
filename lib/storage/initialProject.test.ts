jest.mock("nanoid", () => ({ nanoid: () => "test-project-id" }));

import { existsSync } from "node:fs";
import { getFurnitureAssetById } from "@/lib/furniture/library";
import { createBlankProject } from "@/lib/storage/sampleProject";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";
import { useProjectStore } from "@/store/projectStore";

const storageKey = "ek-planner:project:v1";
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");

function mockStorage(initial: string | null = null) {
  let value = initial;
  const getItem = jest.fn(() => value);
  const setItem = jest.fn((_key: string, next: string) => { value = next; });
  Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: { getItem, setItem } } });
  return { getItem, setItem };
}

beforeEach(() => {
  useProjectStore.setState(useProjectStore.getInitialState(), true);
});

afterEach(() => {
  if (originalWindow) Object.defineProperty(globalThis, "window", originalWindow);
  else Reflect.deleteProperty(globalThis, "window");
});

test("seeds Juniper Reading Room only on initial startup with no saved project", () => {
  const storage = mockStorage();
  useProjectStore.getState().initializeFromStorage();
  const project = useProjectStore.getState().project;
  expect(project.name).toBe("Juniper Reading Room");
  expect(ProjectDataSchema.parse(project).objects).toHaveLength(18);
  expect(project.objects.find((object) => object.id === "juniper-window")).toMatchObject({
    type: "window", hostWallId: "juniper-window-wall",
  });
  expect(project.objects.find((object) => object.id === "juniper-door")).toMatchObject({
    type: "door", hostWallId: "juniper-entry-wall",
  });
  for (const [id, assetId] of [["library", "juniper-library"], ["reading-chair", "ember-reading-chair"]]) {
    expect(project.objects.find((object) => object.id === ("juniper-" + id))).toMatchObject({ assetId, locked: false });
    const asset = getFurnitureAssetById(assetId);
    expect(asset?.modelPath).toBeTruthy();
    expect(existsSync("public" + asset?.modelPath)).toBe(true);
  }
  expect(project.floors.map((floor) => floor.name)).toEqual(["Ground Floor"]);
  expect(storage.setItem).toHaveBeenCalledTimes(1);
  expect(storage.setItem.mock.calls[0][0]).toBe(storageKey);
  expect(ProjectDataSchema.parse(JSON.parse(storage.setItem.mock.calls[0][1]))).toMatchObject({
    id: project.id, name: "Juniper Reading Room",
  });
  // Simulate a fresh page load on the same browser, not another initialization of the hydrated store.
  useProjectStore.setState(useProjectStore.getInitialState(), true);
  useProjectStore.getState().initializeFromStorage();
  expect(useProjectStore.getState().project).toEqual(project);
  expect(storage.setItem).toHaveBeenCalledTimes(1);
});

test("loads an existing saved plan without replacing it", () => {
  const existing = createBlankProject("My existing project");
  const storage = mockStorage(JSON.stringify(existing));
  useProjectStore.getState().initializeFromStorage();
  expect(useProjectStore.getState().project.id).toBe(existing.id);
  expect(useProjectStore.getState().project.name).toBe(existing.name);
  expect(storage.getItem).toHaveBeenCalledWith(storageKey);
  expect(storage.setItem).not.toHaveBeenCalled();
  expect(useProjectStore.getState().project.objects).toEqual(existing.objects);
});
