jest.mock("nanoid", () => ({ nanoid: () => "test-id-123" }));

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createHash } from "node:crypto";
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
      expect(asset.thumbnail).toBe(`/models/catalog-thumbnails/${asset.id}.webp`);
      expect(asset.source.attribution).toBeTruthy();
    }
  });

  test("discovers category filters from the installed asset metadata", () => {
    expect(getFurnitureLibraryCategories()).toEqual(
      Array.from(new Set(furnitureLibrary.map((asset) => asset.category)))
    );
  });

  test("every Furnish entry has its own WebP model thumbnail", () => {
    const imageHashes = new Set<string>();
    for (const { thumbnail } of furnitureLibrary) {
      const data = readFileSync(path.join(process.cwd(), "public", thumbnail.slice(1)));
      expect(data.toString("ascii", 0, 4)).toBe("RIFF");
      expect(data.toString("ascii", 8, 12)).toBe("WEBP");
      expect(data.length).toBeLessThan(35 * 1024);
      imageHashes.add(createHash("sha256").update(data).digest("hex"));
    }
    expect(imageHashes.size).toBe(furnitureLibrary.length);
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
      layerId: "electrical",
    });
    expect(instance.id).toMatch(/^[\w-]+$/);
    expect(instance.createdAt).toBe(instance.modifiedAt);
  });

  test("offers four identifiable tube-light options and mounts the new models high", () => {
    const fixtures = furnitureLibrary.filter((asset) => asset.subcategory === "tube-light");
    expect(fixtures.map((asset) => asset.id)).toEqual([
      "tube-light", "compact-led-tube", "twin-led-tube", "diffused-led-tube",
    ]);
    for (const asset of fixtures) {
      const item = createFurnitureFromLibrary(asset, 1500, 900);
      expect(item).toMatchObject({ category: "lighting", type: "lamp", assetId: asset.id });
      expect(resolveFurnitureAsset(item)?.id).toBe(asset.id);
      expect(asset.fixtureLight?.intensity).toBeGreaterThan(0);
      if (asset.source.platform !== "Local") continue;
      expect(item.elevationMm + item.height).toEqual(2550);
      const model = readFileSync(path.join(process.cwd(), "public", asset.modelPath.slice(1)));
      expect(model.toString("ascii", 0, 4)).toBe("glTF");
      expect(model.readUInt32LE(4)).toBe(2);
      expect(model.readUInt32LE(8)).toBe(model.length);
      const materialChunk = JSON.parse(model.toString("utf8", 20, 20 + model.readUInt32LE(12))) as {
        materials: Array<{ emissiveFactor?: number[] }>;
      };
      expect(materialChunk.materials.some((material) => material.emissiveFactor?.some((value) => value > 0))).toBe(true);
    }
  });

  test("adds five fixtures per category with scale-accurate, lightweight PBR geometry", () => {
    const fixtures = furnitureLibrary.filter(({ modelPath }) => modelPath.includes("/kitchen-bath/"));
    expect(fixtures.filter(({ category }) => category === "kitchen")).toHaveLength(5);
    expect(fixtures.filter(({ category }) => category === "bathroom")).toHaveLength(5);
    for (const asset of fixtures) {
      const item = createFurnitureFromLibrary(asset, 900, 1200);
      expect(resolveFurnitureAsset(item)?.id).toBe(asset.id);
      expect(resolveFurnitureAsset({ ...item, assetId: undefined })?.id).not.toBe(asset.id);
      expect(item.elevationMm).toBe(asset.placementSettings?.elevationMm);
      expect(item.category).toBe(asset.category);
      const glb = readFileSync(path.join(process.cwd(), "public", asset.modelPath.slice(1)));
      expect(glb.toString("ascii", 0, 4)).toBe("glTF");
      expect(glb.readUInt32LE(4)).toBe(2);
      expect(glb.readUInt32LE(8)).toBe(glb.length);
      expect(glb.length).toBeLessThan(80 * 1024);
      const model = JSON.parse(glb.toString("utf8", 20, 20 + glb.readUInt32LE(12))) as {
        meshes: { primitives: { indices: number; attributes: { POSITION: number } }[] }[];
        accessors: { count: number; min: number[]; max: number[] }[];
        materials: { name: string; alphaMode?: string; pbrMetallicRoughness: { roughnessFactor: number; metallicFactor: number } }[];
        textures?: unknown[];
      };
      const primitives = model.meshes.flatMap((mesh) => mesh.primitives);
      const triangles = primitives.reduce((total, primitive) => total + model.accessors[primitive.indices].count / 3, 0);
      expect(triangles).toBeGreaterThan(200);
      expect(triangles).toBeLessThan(2600);
      expect(model.materials.length).toBeGreaterThanOrEqual(3);
      expect(model.materials.every((material) => material.name && Number.isFinite(material.pbrMetallicRoughness.roughnessFactor))).toBe(true);
      expect(model.textures ?? []).toHaveLength(0);
      if (asset.id === "frameless-corner-shower") {
        expect(model.materials.some((material) => material.alphaMode === "BLEND")).toBe(true);
      }
      const positions = primitives.map((primitive) => model.accessors[primitive.attributes.POSITION]);
      for (const [axis, mm] of [item.width, item.height, item.depth].entries()) {
        const low = Math.min(...positions.map(({ min }) => min[axis]));
        const high = Math.max(...positions.map(({ max }) => max[axis]));
        expect((high - low) * 1000).toBeCloseTo(mm, 1);
        expect(axis === 1 ? low : (high + low) / 2).toBeCloseTo(0, 4);
      }
    }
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
