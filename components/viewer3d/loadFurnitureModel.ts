import { LoadingManager } from "three";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { downloadFurnitureModel } from "@/lib/furniture/modelCache";
import { createModelReader } from "@/lib/3d/assets/modelReadiness";

const dracoLoader = new DRACOLoader().setDecoderPath("/draco/");

async function parseFurnitureModel(path: string): Promise<GLTF> {
  const files = await downloadFurnitureModel(path);
  const source = files.get(path);
  if (!source) throw new Error("Missing furniture model: " + path);

  const objectUrls = new Map<string, string>();
  const manager = new LoadingManager().setURLModifier((url) => {
    if (url.startsWith("data:") || url.startsWith("blob:")) return url;
    const resourcePath = new URL(url, window.location.origin).pathname;
    const body = files.get(resourcePath);
    if (!body) throw new Error("Missing furniture model dependency: " + resourcePath);
    let objectUrl = objectUrls.get(resourcePath);
    if (!objectUrl) {
      objectUrl = URL.createObjectURL(body);
      objectUrls.set(resourcePath, objectUrl);
    }
    return objectUrl;
  });
  const loader = new GLTFLoader(manager).setDRACOLoader(dracoLoader).setMeshoptDecoder(MeshoptDecoder);
  try {
    return await loader.parseAsync(await source.arrayBuffer(), path.slice(0, path.lastIndexOf("/") + 1));
  } finally {
    for (const url of objectUrls.values()) URL.revokeObjectURL(url);
  }
}

/** Instances and repeated visits share decoded models; source files remain browser-cached. */
export const readFurnitureModels = createModelReader(
  async (path) => (await parseFurnitureModel(path)).scene,
  (path, error) => console.warn(`Could not load furniture asset "${path}"; using placeholder geometry.`, error),
);
