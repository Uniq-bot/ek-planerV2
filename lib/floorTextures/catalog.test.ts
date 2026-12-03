import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { FLOOR_TEXTURES } from "./catalog";

test("all extracted outdoor materials have unique catalog entries and runtime images", () => {
  const source = path.join(process.cwd(), "public/textures/floor_textures/outdoor_floor_textures");
  const expected = readdirSync(source).filter((name) => name.endsWith(".gltf"))
    .map((name) => name.replace(/_2k\.gltf$/, "").replaceAll("_", "-")).sort();
  expect(FLOOR_TEXTURES.filter((asset) => asset.category === "outdoor").map((asset) => asset.id).sort()).toEqual(expected);
  expect(new Set(FLOOR_TEXTURES.map((asset) => asset.id)).size).toBe(FLOOR_TEXTURES.length);
  for (const asset of FLOOR_TEXTURES) {
    expect(existsSync(path.join(process.cwd(), "public", asset.baseColorUrl))).toBe(true);
    expect(existsSync(path.join(process.cwd(), "public", asset.previewUrl))).toBe(true);
  }
});
