import { WALL_TEXTURES } from "./manifest.generated";
import type { WallTextureAsset } from "./types";

export { WALL_TEXTURES };
export type { WallTextureAsset };

const wallTextureById = new Map(WALL_TEXTURES.map((texture) => [texture.id, texture]));

export function getWallTextureById(id: string | null | undefined): WallTextureAsset | undefined {
  return id ? wallTextureById.get(id) : undefined;
}
