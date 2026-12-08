jest.mock("nanoid", () => ({ nanoid: () => "test-project-id" }));

import { createJuniperReadingRoomProject } from "@/lib/storage/sampleProject";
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

test("seeds Navy Balcony Apartment once in a browser with no saved project", () => {
  const storage = mockStorage();
  useProjectStore.getState().initializeFromStorage();
  const project = useProjectStore.getState().project;
  expect(project.name).toBe("Navy Balcony Apartment");
  expect(ProjectDataSchema.parse(project).objects.length).toBeGreaterThan(0);
  expect(storage.setItem).toHaveBeenCalledTimes(1);
  expect(storage.setItem.mock.calls[0][0]).toBe(storageKey);
  expect(ProjectDataSchema.parse(JSON.parse(storage.setItem.mock.calls[0][1]))).toMatchObject({
    id: project.id, name: "Navy Balcony Apartment",
  });
  // Simulate a fresh page load on the same browser, not another initialization of the hydrated store.
  useProjectStore.setState(useProjectStore.getInitialState(), true);
  useProjectStore.getState().initializeFromStorage();
  expect(useProjectStore.getState().project).toEqual(project);
  expect(storage.setItem).toHaveBeenCalledTimes(1);
});

test("loads an edited former starter without replacing it", () => {
  const existing = { ...createJuniperReadingRoomProject(), name: "My edited reading room" };
  const storage = mockStorage(JSON.stringify(existing));
  useProjectStore.getState().initializeFromStorage();
  expect(useProjectStore.getState().project.id).toBe(existing.id);
  expect(useProjectStore.getState().project.name).toBe(existing.name);
  expect(storage.getItem).toHaveBeenCalledWith(storageKey);
  expect(storage.setItem).not.toHaveBeenCalled();
  expect(useProjectStore.getState().project.objects.map((object) => object.id))
    .toEqual(existing.objects.map((object) => object.id));
});

test("New Blank Project remains empty across browser reloads", () => {
  const storage = mockStorage();
  useProjectStore.getState().initializeFromStorage();
  expect(useProjectStore.getState().project.objects.length).toBeGreaterThan(0);

  useProjectStore.getState().newBlankProject();
  expect(useProjectStore.getState().project).toMatchObject({
    name: "Untitled Floor Plan", objects: [],
  });
  const writes = storage.setItem.mock.calls.length;

  useProjectStore.setState(useProjectStore.getInitialState(), true);
  useProjectStore.getState().initializeFromStorage();
  expect(useProjectStore.getState().project).toMatchObject({
    name: "Untitled Floor Plan", objects: [],
  });
  expect(storage.setItem).toHaveBeenCalledTimes(writes);
});
