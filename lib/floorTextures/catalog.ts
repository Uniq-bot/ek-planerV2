import { FLOOR_TEXTURES } from "./manifest.generated";
import type { FloorTextureAsset } from "./types";

export { FLOOR_TEXTURES };
export type { FloorTextureAsset };

const floorTextureById = new Map(FLOOR_TEXTURES.map((texture) => [texture.id, texture]));

export function getFloorTextureById(id: string | null | undefined): FloorTextureAsset | undefined {
  return id ? floorTextureById.get(id) : undefined;
}
