jest.mock("nanoid", () => ({ nanoid: () => "test-id-123" }));

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import {
  createFurnitureFromLibrary,
  furnitureLibrary,
  getFurnitureAssetById,
  getFurnitureLibraryCategories,
} from "./library";
import { resolveFurnitureAsset } from "@/lib/3d/assets/furnitureAssetResolver";
import { createStarterProject } from "@/lib/storage/sampleProject";

describe("dynamic furniture library", () => {
  test("exposes unique installed assets with valid placement metadata", () => {
    const ids = new Set(furnitureLibrary.map((asset) => asset.id));
    expect(ids.size).toBe(furnitureLibrary.length);
    expect(furnitureLibrary.length).toBeGreaterThan(0);

    for (const asset of furnitureLibrary) {
      expect(asset.modelPath).toMatch(/^\/models\/(furniture|outdoor)\/.+\.(gltf|glb)$/i);
      expect(asset.defaultDimensionsMm.width).toBeGreaterThan(0);
      expect(asset.defaultDimensionsMm.depth).toBeGreaterThan(0);
      expect(asset.defaultDimensionsMm.height).toBeGreaterThan(0);
      expect(asset.objectTypes.length).toBeGreaterThan(0);
      expect(asset.thumbnail).toMatch(/^\/models\/(furniture|outdoor)\/previews\/.+\.svg$/);
      expect(asset.source.attribution).toBeTruthy();
    }
  });

  test("discovers category filters from the installed asset metadata", () => {
    expect(getFurnitureLibraryCategories()).toEqual(
      Array.from(new Set(furnitureLibrary.map((asset) => asset.category)))
    );
  });

  test("all model and preview files exist, including referenced glTF resources", () => {
    for (const asset of furnitureLibrary) {
      const modelPath = path.join(process.cwd(), "public", asset.modelPath.slice(1));
      const thumbnailPath = path.join(process.cwd(), "public", asset.thumbnail.slice(1));
      const licensePath = path.join(path.dirname(modelPath), "license.txt");
      expect(existsSync(modelPath)).toBe(true);
      expect(existsSync(thumbnailPath)).toBe(true);
      expect(existsSync(licensePath)).toBe(true);

      if (asset.modelPath.endsWith(".gltf")) {
        const gltf = JSON.parse(readFileSync(modelPath, "utf8")) as {
          buffers?: Array<{ uri?: string }>;
          images?: Array<{ uri?: string }>;
        };
        const referencedFiles = [
          ...(gltf.buffers ?? []).map((buffer) => buffer.uri),
          ...(gltf.images ?? []).map((image) => image.uri),
        ].filter((uri): uri is string => Boolean(uri) && !uri?.startsWith("data:"));

        for (const uri of referencedFiles) {
          expect(existsSync(path.resolve(path.dirname(modelPath), uri))).toBe(true);
        }
      }
    }
  });

  test("every local GLTF/GLB model folder has a library registry entry", () => {
    const modelsRoot = path.join(process.cwd(), "public", "models", "furniture");
    const discoveredModels: string[] = [];
    const visit = (folder: string) => {
      for (const entry of readdirSync(folder, { withFileTypes: true })) {
        const absolutePath = path.join(folder, entry.name);
        if (entry.isDirectory()) visit(absolutePath);
        else if (/\.(gltf|glb)$/i.test(entry.name)) {
          discoveredModels.push(`/${path.relative(path.join(process.cwd(), "public"), absolutePath).split(path.sep).join("/")}`);
        }
      }
    };
    visit(modelsRoot);
    visit(path.join(process.cwd(), "public", "models", "outdoor"));

    expect(discoveredModels.sort()).toEqual(furnitureLibrary.map((asset) => asset.modelPath).sort());
  });

  test("ships the local Draco decoders used by the GLTF loader", () => {
    for (const file of ["draco_decoder.js", "draco_decoder.wasm", "draco_wasm_wrapper.js"]) {
      expect(existsSync(path.join(process.cwd(), "public", "draco", file))).toBe(true);
    }
  });

  test("new lounge assets render by ID without changing legacy model fallback", () => {
    const item = { type: "chair", category: "living" } as const;
    expect(resolveFurnitureAsset(item)?.id).toBe("garden-swing-chair");
    expect(resolveFurnitureAsset({ ...item, assetId: "cane-lounge-chair" })?.id).toBe("cane-lounge-chair");
  });

  test("creates a persisted furniture instance from asset metadata", () => {
    const item = getFurnitureAssetById("tube-light");
    if (!item) throw new Error("Expected Tube Light asset to be registered.");

    const instance = createFurnitureFromLibrary(item, 1350, 2400);
    expect(instance).toMatchObject({
      assetId: item.id,
      type: "lamp",
      name: item.name,
      x: 1350,
      y: 2400,
      width: item.defaultDimensionsMm.width,
      depth: item.defaultDimensionsMm.depth,
      height: item.defaultDimensionsMm.height,
      elevationMm: item.placementSettings?.elevationMm,
      rotation: item.defaultPlanRotationDeg,
      category: item.category,
      subcategory: item.subcategory,
      shape: item.shape,
      layerId: "furniture",
    });
    expect(instance.id).toMatch(/^[\w-]+$/);
    expect(instance.createdAt).toBe(instance.modifiedAt);
  });

  test("furnishes the three-storey starter with bedroom and living models", () => {
    const starter = createStarterProject();
    const furnitureTypes = new Set(["sofa", "bed", "chair", "table", "wardrobe", "kitchen", "lamp"]);
    const furnishings = starter.objects.filter((object) => furnitureTypes.has(object.type));
    expect(furnishings.length).toBeGreaterThan(0);
    expect(furnishings.filter((object) => object.type === "bed")).toHaveLength(4);
    expect(furnishings.filter((object) => object.type !== "kitchen").every((object) => "assetId" in object && typeof object.assetId === "string")).toBe(true);
  });
});
