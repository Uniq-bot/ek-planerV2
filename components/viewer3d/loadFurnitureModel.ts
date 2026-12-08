import { LoadingManager } from "three";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { downloadFurnitureModel } from "@/lib/furniture/modelCache";

const parsedModels = new Map<string, Promise<GLTF>>();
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

/** Instances share one decoded model, while the source files persist in the browser cache. */
export function getFurnitureModel(path: string): Promise<GLTF> {
  let model = parsedModels.get(path);
  if (!model) {
    model = parseFurnitureModel(path).catch((error: unknown) => {
      parsedModels.delete(path);
      throw error;
    });
    parsedModels.set(path, model);
  }
  return model;
}
