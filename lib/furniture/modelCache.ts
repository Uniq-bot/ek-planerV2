import manifest from "./modelManifest.json";

const MODEL_CACHE = "ekplanner-furniture-models-v1";
const downloadInFlight = new Map<string, Promise<Blob>>();
type ModelPackage = { version: string; resources: string[]; textureUrls?: Record<string, string> };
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

async function fetchModelFile(cache: Cache | undefined, url: string, source: string): Promise<Blob> {
  try {
    const saved = await cache?.match(url);
    if (saved) return await saved.blob();
  } catch {
    // A cache read is optional; the model should still be usable.
  }

  // Cache under the versioned glTF path so online and offline loaders use
  // the same resource keys, including after an encoding change.
  let response = await fetch(source);
  if (source !== url && (response.status === 404 || response.headers.get("content-type")?.includes("text/html"))) {
    // A direct Next.js start may have skipped the asset generation step.
    response = await fetch(url);
  }
  if (!response.ok || response.status === 206 ||
      response.headers.get("content-type")?.includes("text/html")) {
    throw new Error("Could not download model file: " + url);
  }

  const body = await response.blob();
  try {
    if (cache) await cache.put(url, new Response(body));
  } catch {
    // A full or blocked cache should not prevent the user from placing furniture.
  }
  return body;
}

function getModelFile(cache: Cache | undefined, url: string, source = url): Promise<Blob> {
  let pending = downloadInFlight.get(url);
  if (!pending) {
    pending = fetchModelFile(cache, url, source).finally(() => downloadInFlight.delete(url));
    downloadInFlight.set(url, pending);
  }
  return pending;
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
        const body = await getModelFile(cache, versionedFile(path, entry.version), entry.textureUrls?.[path]);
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
