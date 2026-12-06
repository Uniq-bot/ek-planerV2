import type { FurnitureCategory, FurnitureObject } from "@/types/objects";

export type FurnitureAssetVector = [number, number, number];

export interface FurnitureAssetSource {
  platform: "Sketchfab" | "Local";
  creator: string;
  modelName: string;
  modelUrl: string;
  license: string;
  attribution: string;
}

export interface FurnitureAssetPlacementSettings {
  elevationMm?: number;
  anchorPoint?: FurnitureObject["anchorPoint"];
}

interface FurnitureAssetBase {
  id: string;
  name: string;
  category: FurnitureCategory;
  objectTypes: FurnitureObject["type"][];
  subcategory?: string;
  shape: FurnitureObject["shape"];
  defaultDimensionsMm: {
    width: number;
    depth: number;
    height: number;
  };
  defaultPlanRotationDeg?: number;
  /** Do not silently use this mesh for older objects that have no asset ID. */
  explicitAssetOnly?: boolean;
  placementSettings?: FurnitureAssetPlacementSettings;
  /** Optional, unshadowed fixture light for the editor preview. */
  fixtureLight?: { color: string; intensity: number; distance: number };
  material: FurnitureObject["material"];
  color: string;
  source: FurnitureAssetSource;
  /** Unit correction applied before fitting the model to project dimensions. */
  defaultScale: FurnitureAssetVector;
  /** Model orientation correction applied before fitting; values are radians. */
  defaultRotation?: FurnitureAssetVector;
  thumbnail: string;
}

export interface FurnitureAsset extends FurnitureAssetBase {
  status: "installed";
  /** Public path to a local GLB or glTF file. */
  modelPath: string;
}

export interface FurnitureAssetCandidate extends FurnitureAssetBase {
  status: "pending-download";
  modelPath: null;
  suggestedModelPath: string;
  estimatedTriangles?: number;
}

export type FurnitureAssetRegistryEntry = FurnitureAsset | FurnitureAssetCandidate;

export function isInstalledFurnitureAsset(
  asset: FurnitureAssetRegistryEntry
): asset is FurnitureAsset {
  return asset.status === "installed" && asset.modelPath.length > 0;
}
