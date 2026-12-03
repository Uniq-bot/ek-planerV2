export interface FloorTextureAsset {
  id: string;
  name: string;
  category: "indoor" | "outdoor";
  baseColorUrl: string;
  previewUrl: string;
  defaultRoughness: number;
}
