import type { SceneFurniture } from "@/lib/3d/sceneModel";
import type { FurnitureAssetVector } from "./furnitureAssetTypes";

export interface FurnitureBounds {
  min: FurnitureAssetVector;
  max: FurnitureAssetVector;
}

export interface FurnitureModelFit {
  scale: FurnitureAssetVector;
  position: FurnitureAssetVector;
}

/** Fits already oriented/corrected model bounds to project dimensions and floor origin. */
export function computeFurnitureModelFit(
  item: Pick<SceneFurniture, "widthMm" | "heightMm" | "depthMm">,
  bounds: FurnitureBounds
): FurnitureModelFit {
  const sourceSize = bounds.max.map((max, index) => max - bounds.min[index]);
  const targetSize = [item.widthMm, item.heightMm, item.depthMm].map((value) =>
    Math.max(60, value) / 1000
  );

  if (
    sourceSize.some((value) => !Number.isFinite(value) || value <= 0) ||
    targetSize.some((value) => !Number.isFinite(value) || value <= 0)
  ) {
    throw new Error("Furniture model has invalid bounds or target dimensions.");
  }

  const scale = targetSize.map((value, index) => value / sourceSize[index]) as FurnitureAssetVector;
  const position = [
    -((bounds.min[0] + bounds.max[0]) / 2) * scale[0],
    -bounds.min[1] * scale[1],
    -((bounds.min[2] + bounds.max[2]) / 2) * scale[2],
  ].map((value) => Object.is(value, -0) ? 0 : value) as FurnitureAssetVector;

  return { scale, position };
}
