import { nanoid } from "nanoid";
import type { FurnitureCategory, FurnitureObject } from "@/types/objects";
import { FURNITURE_ASSET_REGISTRY } from "@/lib/3d/assets/furnitureAssets";
import { isInstalledFurnitureAsset, type FurnitureAsset } from "@/lib/3d/assets/furnitureAssetTypes";

/** The furniture library is the installed asset registry, with no duplicate catalog. */
export const furnitureLibrary: readonly FurnitureAsset[] = FURNITURE_ASSET_REGISTRY
  .filter(isInstalledFurnitureAsset)
  .map((asset) => ({ ...asset, thumbnail: `/models/catalog-thumbnails/${asset.id}.webp` }));

export const DEFAULT_FURNITURE_ASSET_ID = furnitureLibrary[0]?.id ?? null;

export function getFurnitureAssetById(id: string | null | undefined): FurnitureAsset | null {
  return furnitureLibrary.find((asset) => asset.id === id) ?? null;
}

export function getFurnitureLibraryCategories(): FurnitureCategory[] {
  return Array.from(new Set(furnitureLibrary.map((asset) => asset.category)));
}

export function createFurnitureFromLibrary(
  item: FurnitureAsset,
  x: number,
  y: number
): FurnitureObject {
  const now = new Date().toISOString();
  const dimensions = item.defaultDimensionsMm;

  return {
    id: nanoid(10),
    assetId: item.id,
    type: item.objectTypes[0],
    name: item.name,
    x,
    y,
    width: dimensions.width,
    depth: dimensions.depth,
    height: dimensions.height,
    elevationMm: item.placementSettings?.elevationMm ?? 0,
    rotation: item.defaultPlanRotationDeg ?? 0,
    layerId: item.category === "lighting" ? "electrical" : "furniture",
    visible: true,
    locked: false,
    shape: item.shape,
    material: item.material,
    color: item.color,
    category: item.category,
    subcategory: item.subcategory,
    anchorPoint: item.placementSettings?.anchorPoint ?? "center",
    createdAt: now,
    modifiedAt: now,
  };
}
