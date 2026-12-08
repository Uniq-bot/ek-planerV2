import manifest from "./modelManifest.json";

const MODEL_CACHE = "ekplanner-furniture-models-v1";
const downloadInFlight = new Map<string, Promise<Response>>();
type ModelPackage = { version: string; resources: string[] };
export type ModelProgress = { loaded: number; total: number };
const modelPackages: Record<string, ModelPackage> = manifest;

function versionedFile(path: string, version: string) {
  return path + "?v=" + version;
}

async function openModelCache(): Promise<Cache | undefined> {
  try {
    return await globalThis.caches?.open(MODEL_CACHE);
  } catch {
    // Private browsing, insecure contexts and storage restrictions can disable Cache Storage.
    return undefined;
  }
}

/** A model is downloaded only when this revision and every dependency are cached. */
export async function getCachedFurnitureModelPaths(): Promise<ReadonlySet<string>> {
  const cache = await openModelCache();
  if (!cache) return new Set();
  try {
    const cachedFiles = new Set((await cache.keys()).map(({ url }) => {
      const { pathname, search } = new URL(url);
      return pathname + search;
    }));
    return new Set(Object.entries(modelPackages)
      .filter(([path, { version, resources }]) =>
        [path, ...resources].every((file) => cachedFiles.has(versionedFile(file, version))))
      .map(([path]) => path));
  } catch {
    return new Set();
  }
}

async function fetchModelFile(cache: Cache | undefined, url: string): Promise<Response> {
  try {
    const saved = await cache?.match(url);
    if (saved) return saved;
  } catch {
    // A cache read is optional; the model should still be usable.
  }

  const response = await fetch(url);
  if (!response.ok || response.status === 206 ||
      response.headers.get("content-type")?.includes("text/html")) {
    throw new Error("Could not download model file: " + url);
  }

  try {
    if (cache) await cache.put(url, response.clone());
  } catch {
    // A full or blocked cache should not prevent the user from placing furniture.
  }
  return response;
}

function getModelFile(cache: Cache | undefined, url: string): Promise<Response> {
  let pending = downloadInFlight.get(url);
  if (!pending) {
    pending = fetchModelFile(cache, url).finally(() => downloadInFlight.delete(url));
    downloadInFlight.set(url, pending);
  }
  return pending.then((response) => response.clone());
}

/** Fetch only this catalog model and its own textures/buffers. */
export async function downloadFurnitureModel(
  modelPath: string,
  onProgress?: (progress: ModelProgress) => void,
  retainFiles = true
): Promise<Map<string, Blob>> {
  const entry = modelPackages[modelPath];
  if (!entry?.version) throw new Error("Missing furniture model manifest entry: " + modelPath);
  const paths = [modelPath, ...entry.resources];
  const cache = await openModelCache();
  const files = new Map<string, Blob>();
  let next = 0;
  let loaded = 0;
  let failed = false;
  const total = paths.length;
  onProgress?.({ loaded, total });
  await Promise.all(Array.from({ length: Math.min(4, total) }, async () => {
    try {
      while (!failed && next < total) {
        const path = paths[next++];
        const response = await getModelFile(cache, versionedFile(path, entry.version));
        const body = await response.blob();
        if (failed) return;
        if (retainFiles) files.set(path, body);
        onProgress?.({ loaded: ++loaded, total });
      }
    } catch (error) {
      failed = true;
      throw error;
    }
  }));
  return files;
}
