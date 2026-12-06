// Render genuine model thumbnails. Run with Blender installed:
//   node scripts/build-catalog-thumbnails.mjs [asset-id …]
// Set BLENDER_BIN if the Blender executable is not on PATH.
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import ts from "typescript";

const root = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(import.meta.url);
const extensions = require.extensions;
const previousTsLoader = extensions[".ts"];
const wanted = process.argv.slice(2);
let registry;
try {
  // The asset modules have no browser dependencies. Load their metadata
  // directly rather than maintaining a duplicate inventory of the catalog.
  extensions[".ts"] = (module, path) => module._compile(ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, path);
  ({ FURNITURE_ASSET_REGISTRY: registry } = require(join(root, "lib/3d/assets/furnitureAssets.ts")));
} finally {
  if (previousTsLoader) extensions[".ts"] = previousTsLoader;
  else delete extensions[".ts"];
}

const unknown = wanted.filter((id) => !registry.some((asset) => asset.id === id));
if (unknown.length > 0) throw new Error("Unknown catalog IDs: " + unknown.join(", "));
const assets = registry.filter((asset) => wanted.length === 0 || wanted.includes(asset.id))
  .map(({ id, modelPath }) => ({ id, file: join(root, "public", modelPath) }));
const output = join(root, "public/models/catalog-thumbnails");
const blender = process.env.BLENDER_BIN || "blender";
const scratch = mkdtempSync(join(tmpdir(), "ek-catalog-"));
try {
  const manifest = join(scratch, "assets.json");
  mkdirSync(output, { recursive: true });
  writeFileSync(manifest, JSON.stringify(assets));
  const result = spawnSync(blender, [
    "--background", "--factory-startup", "--threads", "6", "--python-exit-code", "1",
    "--python", join(root, "scripts/render-catalog-thumbnails.py"), "--", manifest, scratch,
  ], { stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error("Blender did not finish rendering (" + result.status + ").");
  for (const { id } of assets) {
    const png = join(scratch, id + ".png");
    if (!existsSync(png)) throw new Error("Missing render for " + id);
    await sharp(png).resize(160, 160).webp({ quality: 86 }).toFile(join(output, id + ".webp"));
  }
  console.log("Rendered " + assets.length + " catalog thumbnails.");
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
