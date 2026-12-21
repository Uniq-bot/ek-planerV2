import type { WallMaterial, WallMaterialAssignment, WallMaterialType } from "@/types/objects";

// Untinted concrete is the default for both new walls and older saved plans.
export const DEFAULT_WALL_COLOR = "#FFFFFF";

export function getLegacyWallMaterial(type: WallMaterialType): WallMaterial {
  switch (type) {
    case "brick":
      return "brick";
    case "wood":
      return "wood";
    case "stone":
    case "tiles":
      return "stone";
    case "paint":
    case "wallpaper":
      return "drywall";
    case "concrete":
    case "other":
      return "concrete";
  }
}

export function makeWallMaterialAssignment(
  materialId: string,
  textureAssetId: string | null,
  materialType: WallMaterialType,
  defaults?: Partial<Pick<WallMaterialAssignment, "scaleX" | "scaleY" | "roughness" | "colorTint">>
): WallMaterialAssignment {
  return {
    materialId,
    textureAssetId,
    scaleX: defaults?.scaleX ?? 2,
    scaleY: defaults?.scaleY ?? 2,
    roughness: defaults?.roughness ?? 0.9,
    materialType,
    ...(defaults?.colorTint ? { colorTint: defaults.colorTint } : {}),
  };
}
