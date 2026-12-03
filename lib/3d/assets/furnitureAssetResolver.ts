import type { SceneFurniture } from "@/lib/3d/sceneModel";
import { FURNITURE_ASSET_REGISTRY } from "./furnitureAssets";
import {
  isInstalledFurnitureAsset,
  type FurnitureAsset,
  type FurnitureAssetRegistryEntry,
} from "./furnitureAssetTypes";

export function resolveFurnitureAsset(
  item: Pick<SceneFurniture, "assetId" | "type" | "category" | "subcategory">,
  registry: readonly FurnitureAssetRegistryEntry[] = FURNITURE_ASSET_REGISTRY
): FurnitureAsset | null {
  const installed = registry.filter(isInstalledFurnitureAsset);

  if (item.assetId) {
    const exactAsset = installed.find((asset) => asset.id === item.assetId);
    return exactAsset?.objectTypes.includes(item.type) ? exactAsset : null;
  }

  const compatible = installed.filter((asset) => !asset.explicitAssetOnly && asset.objectTypes.includes(item.type));
  if (item.subcategory) {
    const exactSubcategory = compatible.find((asset) => asset.subcategory === item.subcategory);
    if (exactSubcategory) return exactSubcategory;
  }

  if (item.category) {
    const categoryMatch = compatible.find((asset) => asset.category === item.category);
    if (categoryMatch) return categoryMatch;
  }

  return compatible[0] ?? null;
}
