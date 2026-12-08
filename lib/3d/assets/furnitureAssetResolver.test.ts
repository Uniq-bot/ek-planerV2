import { FURNITURE_ASSET_REGISTRY } from "./furnitureAssets";
import { resolveFurnitureAsset } from "./furnitureAssetResolver";
import { computeFurnitureModelFit } from "./furnitureModelFit";
import type { FurnitureAsset } from "./furnitureAssetTypes";

const sofaDefault: FurnitureAsset = {
  id: "sofa-default",
  name: "Default Sofa",
  category: "living",
  objectTypes: ["sofa"],
  shape: "rectangle",
  defaultDimensionsMm: { width: 2000, depth: 900, height: 850 },
  material: "fabric",
  color: "#FFFFFF",
  status: "installed",
  modelPath: "/models/furniture/sofas/default.glb",
  thumbnail: "/models/furniture/previews/default.svg",
  defaultScale: [1, 1, 1],
  source: {
    platform: "Sketchfab",
    creator: "Test Creator",
    modelName: "Default Sofa",
    modelUrl: "https://sketchfab.com/3d-models/default-sofa-test",
    license: "CC-BY-4.0",
    attribution: "Default Sofa by Test Creator, licensed under CC-BY-4.0.",
  },
};

describe("furniture asset registry and resolver", () => {
  test("contains only installed local models", () => {
    expect(FURNITURE_ASSET_REGISTRY.length).toBeGreaterThan(0);
    expect(FURNITURE_ASSET_REGISTRY.every((asset) => asset.status === "installed")).toBe(true);
  });

  test("resolves a furniture instance by its stable asset ID", () => {
    const item = {
      assetId: "bed",
      type: "bed" as const,
      category: "bedroom" as const,
      subcategory: "bed",
    };
    expect(resolveFurnitureAsset(item)?.id).toBe("bed");
  });

  test("does not substitute a different model when a saved asset ID is missing or incompatible", () => {
    expect(resolveFurnitureAsset({ assetId: "removed-model", type: "sofa" })).toBeNull();
    expect(resolveFurnitureAsset({ assetId: "bed", type: "sofa" })).toBeNull();
  });

  test("keeps legacy projects without asset IDs compatible by type and category", () => {
    const sectional = { ...sofaDefault, id: "sofa-sectional", subcategory: "sectional" };
    const item = { type: "sofa" as const, category: "living" as const, subcategory: "sectional" };
    expect(resolveFurnitureAsset(item, [sofaDefault, sectional])).toBe(sectional);
    expect(resolveFurnitureAsset({ type: "sofa" }, [sofaDefault])).toBe(sofaDefault);
    expect(resolveFurnitureAsset({ type: "bed" }, [sofaDefault])).toBeNull();
  });
});

describe("computeFurnitureModelFit", () => {
  test("fits custom project dimensions and grounds an off-center model bound", () => {
    const fit = computeFurnitureModelFit(
      { widthMm: 1800, heightMm: 800, depthMm: 1200 },
      { min: [-0.5, 0.25, -1], max: [1.5, 1.25, 1] }
    );

    expect(fit.scale).toEqual([0.9, 0.8, 0.6]);
    expect(fit.position).toEqual([-0.45, -0.2, 0]);
  });

  test("clamps very small project dimensions to the existing 60 mm minimum", () => {
    const fit = computeFurnitureModelFit(
      { widthMm: 10, heightMm: 10, depthMm: 10 },
      { min: [-0.5, 0, -0.5], max: [0.5, 1, 0.5] }
    );

    expect(fit.scale).toEqual([0.06, 0.06, 0.06]);
    expect(fit.position).toEqual([0, 0, 0]);
  });

  test("rejects empty or non-finite model bounds so the scene can use its fallback", () => {
    expect(() => computeFurnitureModelFit(
      { widthMm: 1000, heightMm: 1000, depthMm: 1000 },
      { min: [0, 0, 0], max: [0, 1, 1] }
    )).toThrow(/invalid bounds/i);
  });
});

describe("2D and 3D furniture facing", () => {
  test.each([
    "cane-lounge-chair", "ivory-barrel-chair", "ember-reading-chair",
    "linen-sofa", "gallery-sofa", "oak-platform-bed",
  ])("%s places the authored back on the same side as its 2D footprint", (id) => {
    const asset = FURNITURE_ASSET_REGISTRY.find((model) => model.id === id)!;
    // At zero plan rotation, the 2D back points up (-Y). 3D sources for
    // this family have a rear vector of local -Z before model correction.
    const modelYaw = asset.defaultRotation?.[1] ?? 0;
    for (const planAngle of [0, 30, 90, 180, 270]) {
      const angle = planAngle * Math.PI / 180;
      const meshYaw = angle + modelYaw;
      const worldBack = { x: -Math.sin(meshYaw), z: Math.cos(meshYaw) };
      expect(worldBack.x).toBeCloseTo(Math.sin(angle));
      expect(worldBack.z).toBeCloseTo(-Math.cos(angle));
    }
  });
});
