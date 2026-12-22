jest.mock("nanoid", () => ({ nanoid: () => crypto.randomUUID() }));

import { createJuniperReadingRoomProject } from "@/lib/storage/sampleProject";
import { listLocalProjects, readLocalProject } from "./localProjectStorage";
import { ProjectDataSchema } from "@/lib/validation/projectSchema";
import { useProjectStore } from "@/store/projectStore";

const storageKey = "ek-planner:project:v1";
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");

function mockStorage(initial: string | null = null) {
  const values = new Map<string, string>();
  if (initial !== null) values.set(storageKey, initial);
  const storage = {
    get length() { return values.size; },
    key: (i: number) => Array.from(values.keys())[i] ?? null,
    getItem: jest.fn((key: string) => values.get(key) ?? null),
    setItem: jest.fn((key: string, next: string) => { values.set(key, next); }),
    removeItem: (key: string) => values.delete(key),
  };
  Object.defineProperty(globalThis, "window", { configurable: true, value: { localStorage: storage } });
  return storage;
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

const state = useProjectStore.getState;
function reload() {
  useProjectStore.setState(useProjectStore.getInitialState(), true);
  state().initializeFromStorage();
  return state();
}

test("switching flushes pending edits and keeps independent copies across reload", () => {
  mockStorage();
  const original = reload().project;
  state().renameProject("House A");
  expect(state().newBlankProject("House B")).toBe(true);
  const second = state().project.id;
  expect(reload().project.name).toBe("House B");
  expect(state().openLocal(original.id)).toBe(true);
  expect(reload().project.name).toBe("House A");
  expect(state().openCopy({ ...original, name: "Imported" })).toBe(true);
  expect(state().project.id).not.toBe(original.id);
  expect(listLocalProjects()).toHaveLength(3);
  expect(readLocalProject(second).project?.name).toBe("House B");
  expect(readLocalProject(original.id).project?.name).toBe("House A");
});

test("recovers a damaged secondary record without rotating invalid data into the backup", () => {
  const storage = mockStorage();
  reload();
  state().newBlankProject("Original");
  state().renameProject("Latest");
  expect(state().saveNow()).toBe(true);
  expect(state().saveNow()).toBe(true);
  expect(readLocalProject(state().project.id).previous?.name).toBe("Original");
  const key = state().snapshot!.key;
  storage.setItem(key, "{");
  expect(reload().project.name).toBe("Original");
  expect(state().notice).toMatch(/Recovered/);
  expect(storage.getItem(key)).toBe("{");
  state().renameProject("Fixed");
  expect(state().saveNow()).toBe(true);
  expect(reload().project.name).toBe("Fixed");
  expect(readLocalProject(state().project.id).previous?.name).toBe("Original");
});

test("no starter overwrites an unreadable legacy project", () => {
  const storage = mockStorage("bad JSON");
  expect(reload().saveStatus).toBe("error");
  expect(storage.setItem).not.toHaveBeenCalled();
  expect(state().saveNow()).toBe(true);
  expect(storage.getItem(storageKey)).toBe("bad JSON");
  expect(reload().project.objects).toHaveLength(0);
});

test("full storage reports failed initialization and blocks a destructive switch", () => {
  const storage = mockStorage();
  storage.setItem.mockImplementation(() => { throw new DOMException("Full", "QuotaExceededError"); });
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  try {
    const initial = reload();
    expect(initial.saveStatus).toBe("error");
    expect(initial.lastSavedAt).toBeNull();
    expect(state().newBlankProject()).toBe(false);
    expect(state().project).toBe(initial.project);
  } finally { log.mockRestore(); }
});

test("stale edits can be saved independently without overwriting another tab", () => {
  const storage = mockStorage();
  const original = reload().project;
  storage.setItem(storageKey, JSON.stringify({ ...original, name: "Other tab" }));
  state().renameProject("My changes");
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  try {
    expect(state().saveNow()).toBe(false);
    expect(state().openCopy(state().project, true)).toBe(true);
    expect(reload().project.name).toBe("My changes");
    expect(readLocalProject(original.id).project?.name).toBe("Other tab");
  } finally { log.mockRestore(); }
});
