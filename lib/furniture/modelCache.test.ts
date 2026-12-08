import { execFileSync } from "node:child_process";
import { downloadFurnitureModel } from "./modelCache";
import manifest from "./modelManifest.json";
import { furnitureLibrary } from "./library";
jest.mock("nanoid", () => ({ nanoid: () => "test-id" }));

const GLB = "/models/furniture/kitchen-bath/countertop-stand-mixer.glb";
const GLTF = "/models/furniture/table/scene.gltf";

const originalCaches = Object.getOwnPropertyDescriptor(globalThis, "caches");
const originalFetch = globalThis.fetch;

afterEach(() => {
  if (originalCaches) Object.defineProperty(globalThis, "caches", originalCaches);
  else Reflect.deleteProperty(globalThis, "caches");
  globalThis.fetch = originalFetch;
});

function setupCache(saved = new Map<string, Response>()) {
  const cache = {
    match: jest.fn(async (key: string) => saved.get(key)?.clone()),
    put: jest.fn(async (key: string, value: Response) => {
      // Simulate persistent storage taking ownership of the full body.
      saved.set(key, new Response(await value.blob(), { headers: value.headers }));
    }),
  };
  Object.defineProperty(globalThis, "caches", {
    value: { open: jest.fn().mockResolvedValue(cache) },
    configurable: true,
  });
  globalThis.fetch = jest.fn(async (url) => new Response(String(url)));
  return { cache, saved, fetch: jest.mocked(globalThis.fetch) };
}

test("the generated model packages match all catalog entries and on-disk contents", () => {
  expect(Object.keys(manifest).sort()).toEqual(furnitureLibrary.map((asset) => asset.modelPath).sort());
  execFileSync(process.execPath, ["scripts/build-furniture-model-manifest.mjs", "--check"]);
});

test("Add downloads only the selected GLB, which a later browser session can read without network", async () => {
  const { fetch, saved } = setupCache();
  const progress = jest.fn();
  expect((await downloadFurnitureModel(GLB, progress, false)).size).toBe(0);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(fetch).toHaveBeenCalledWith(GLB + "?v=" + manifest[GLB].version);
  expect(progress.mock.calls).toEqual([[{ loaded: 0, total: 1 }], [{ loaded: 1, total: 1 }]]);
  const later = setupCache(saved);
  later.fetch.mockRejectedValue(new Error("offline"));
  const files = await downloadFurnitureModel(GLB);
  expect(await files.get(GLB)?.text()).toContain(GLB);
  expect(later.fetch).not.toHaveBeenCalled();
});

test("glTF dependencies are cached with the model and concurrent users share one request per file", async () => {
  const { fetch } = setupCache();
  const assets = [GLTF, ...manifest[GLTF].resources];
  expect(assets.length).toBeGreaterThan(1);
  const [a, b] = await Promise.all([downloadFurnitureModel(GLTF), downloadFurnitureModel(GLTF)]);
  expect(Array.from(a.keys()).sort()).toEqual(assets.sort());
  expect(await b.get(GLTF)?.text()).toContain(GLTF);
  expect(fetch).toHaveBeenCalledTimes(assets.length);
});

test("a failed asset request is retryable and HTML responses do not poison the cache", async () => {
  const { cache, fetch } = setupCache();
  fetch.mockResolvedValueOnce(new Response("<html />", { headers: { "content-type": "text/html" } }));
  await expect(downloadFurnitureModel(GLB)).rejects.toThrow("Could not download");
  expect(cache.put).not.toHaveBeenCalled();
  await expect(downloadFurnitureModel(GLB)).resolves.toHaveProperty("size", 1);
});

test("the planner still downloads and uses a model when Cache Storage is blocked", async () => {
  const { cache, fetch } = setupCache();
  cache.match.mockRejectedValue(new Error("storage blocked"));
  cache.put.mockRejectedValue(new Error("quota exceeded"));
  await expect(downloadFurnitureModel(GLB)).resolves.toHaveProperty("size", 1);
  expect(fetch).toHaveBeenCalledTimes(1);
});
