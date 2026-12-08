import { createModelReader } from "./modelReadiness";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

function suspended(read: () => unknown): Promise<void> {
  try { read(); } catch (value) {
    if (value instanceof Promise) return value;
    throw value;
  }
  throw new Error("Expected the scene to wait for models");
}

test("starts all visible models in parallel, revealing none until the last one is ready", async () => {
  const chair = deferred<string>();
  const table = deferred<string>();
  const load = jest.fn((path: string) => path === "chair" ? chair.promise : table.promise);
  const read = createModelReader(load, jest.fn());
  const paths = ["chair", "table", "chair"];
  const chairReady = suspended(() => read(paths));
  await Promise.resolve();
  expect(load.mock.calls).toEqual([["chair"], ["table"]]);
  chair.resolve("chair mesh");
  await chairReady;
  const tableReady = suspended(() => read(paths));
  table.resolve("table mesh");
  await tableReady;
  expect([...read(paths)]).toEqual([["chair", "chair mesh"], ["table", "table mesh"]]);
  expect(load).toHaveBeenCalledTimes(2);
  expect(read([]).size).toBe(0);
});

test("a model failure releases the loading screen and allows the generic fallback", async () => {
  const model = deferred<string>();
  const error = new Error("not found");
  const load = jest.fn(() => model.promise);
  const onError = jest.fn();
  const read = createModelReader(load, onError);
  const pending = suspended(() => read(["missing"]));
  model.reject(error);
  await pending;
  expect(read(["missing"]).get("missing")).toBeNull();
  expect(onError).toHaveBeenCalledWith("missing", error);
  expect(load).toHaveBeenCalledTimes(1);
});
