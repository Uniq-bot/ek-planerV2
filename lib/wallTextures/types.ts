import type { WallMaterialType } from "@/types/objects";

export interface WallTextureAsset {
  id: string;
  name: string;
  category: WallMaterialType;
  baseColorUrl: string;
  previewUrl: string;
  normalMapUrl?: string;
  roughnessMapUrl?: string;
  defaultScaleX: number;
  defaultScaleY: number;
  defaultRoughness: number;
}
