jest.mock("nanoid", () => ({ nanoid: () => "test-project-id" }));

import { createBlankProject } from "@/lib/storage/sampleProject";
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

test("seeds ek-planer-new only on initial startup with no saved project", () => {
  const storage = mockStorage();
  useProjectStore.getState().initializeFromStorage();
  const project = useProjectStore.getState().project;
  expect(project.name).toBe("ek-planer-new");
  expect(project.floors.map((floor) => floor.name)).toEqual(["Ground Floor", "1st Floor", "2nd Floor", "Roof"]);
  expect(project.objects.filter((object) => object.type === "floor-opening")).toHaveLength(2);
  expect(storage.setItem).toHaveBeenCalledTimes(1);
  expect(storage.setItem.mock.calls[0][0]).toBe(storageKey);
  expect(JSON.parse(storage.setItem.mock.calls[0][1]).name).toBe("ek-planer-new");
  useProjectStore.getState().initializeFromStorage();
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
});
