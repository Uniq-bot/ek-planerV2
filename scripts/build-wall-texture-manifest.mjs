import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const sourceRoot = path.join(root, "public", "textures");
const generatedRoot = path.join(root, "public", "wall-materials");
const manifestPath = path.join(root, "lib", "wallTextures", "manifest.generated.ts");
const supportedImage = /\.(avif|jpe?g|png|webp)$/i;
const categoryNames = new Set([
  "paint",
  "concrete",
  "brick",
  "stone",
  "wood",
  "wallpaper",
  "tiles",
  "other",
]);

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true }).catch(() => []);
  const nested = await Promise.all(
    entries.map((entry) => {
      const absolute = path.join(directory, entry.name);
      return entry.isDirectory() ? listFiles(absolute) : [absolute];
    })
  );
  return nested.flat();
}

function slug(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function displayName(value) {
  return value
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
    .trim();
}

function categoryFor(value) {
  const tokens = value.toLowerCase();
  for (const category of ["wallpaper", "concrete", "brick", "stone", "wood", "paint", "tiles"]) {
    if (tokens.includes(category)) return category;
  }
  return "other";
}

function defaultsFor(category) {
  const defaults = {
    paint: [3, 2.7, 0.94],
    concrete: [2, 2, 0.9],
    brick: [2, 2, 0.92],
    stone: [2, 2, 0.88],
    wood: [2, 0.8, 0.82],
    wallpaper: [2, 2, 0.94],
    tiles: [1, 1, 0.72],
    other: [2, 2, 0.88],
  };
  const [defaultScaleX, defaultScaleY, defaultRoughness] = defaults[category];
  return { defaultScaleX, defaultScaleY, defaultRoughness };
}

function imagePathForGltf(gltfPath, document, textureRef) {
  if (!textureRef || !Number.isInteger(textureRef.index)) return undefined;
  const texture = document.textures?.[textureRef.index];
  const image = texture && document.images?.[texture.source];
  if (!image?.uri || image.uri.startsWith("data:")) return undefined;
  const absolute = path.resolve(path.dirname(gltfPath), decodeURIComponent(image.uri));
  const relative = path.relative(sourceRoot, absolute);
  if (relative.startsWith("..") || path.isAbsolute(relative)) return undefined;
  return absolute;
}

async function optimizeImage(source, output, { preview = false, dataMap = false } = {}) {
  const pipeline = sharp(source, { failOn: "error" }).rotate();
  const resized = pipeline.resize({
    width: preview ? 256 : 1024,
    height: preview ? 256 : 1024,
    fit: "inside",
    withoutEnlargement: true,
  });
  await resized
    .webp(dataMap ? { lossless: true, effort: 5 } : { quality: preview ? 78 : 90, effort: 5 })
    .toFile(output);
  return (await stat(output)).size;
}

await mkdir(generatedRoot, { recursive: true });
const allFiles = await listFiles(sourceRoot);
const gltfFiles = allFiles.filter((file) => file.toLowerCase().endsWith(".gltf"));
const assets = [];
const referencedImages = new Set();

for (const gltfPath of gltfFiles) {
  const document = JSON.parse(await readFile(gltfPath, "utf8"));
  const relativeModel = path.relative(sourceRoot, gltfPath);
  const materials = document.materials ?? [];
  for (const material of materials) {
    const pbr = material.pbrMetallicRoughness ?? {};
    const baseColorPath = imagePathForGltf(gltfPath, document, pbr.baseColorTexture);
    if (!baseColorPath || !supportedImage.test(baseColorPath)) continue;
    const normalPath = imagePathForGltf(gltfPath, document, material.normalTexture);
    const roughnessPath = imagePathForGltf(gltfPath, document, pbr.metallicRoughnessTexture);
    [baseColorPath, normalPath, roughnessPath].filter(Boolean).forEach((file) => referencedImages.add(file));

    const materialName = material.name || path.basename(gltfPath, ".gltf");
    const id = slug(materialName);
    const category = categoryFor(`${relativeModel} ${materialName}`);
    const texture = {
      id,
      name: displayName(materialName),
      category,
      baseColorUrl: `/wall-materials/${id}-base.webp`,
      previewUrl: `/wall-materials/${id}-preview.webp`,
      ...defaultsFor(category),
    };
    if (normalPath) texture.normalMapUrl = `/wall-materials/${id}-normal.webp`;
    if (roughnessPath) texture.roughnessMapUrl = `/wall-materials/${id}-roughness.webp`;
    assets.push({ texture, baseColorPath, normalPath, roughnessPath });
  }
}

const wallRoot = path.join(sourceRoot, "walls");
for (const source of allFiles.filter((file) => supportedImage.test(file) && file.startsWith(wallRoot))) {
  if (referencedImages.has(source)) continue;
  const relative = path.relative(wallRoot, source);
  const normalized = relative.split(path.sep).join("/");
  const parts = normalized.split("/");
  const directoryCategory = parts.length > 1 && categoryNames.has(parts[0].toLowerCase())
    ? parts[0].toLowerCase()
    : undefined;
  const basename = path.basename(source, path.extname(source));
  if (/(?:^|[_-])(normal|normals|nor|roughness|rough|arm|ao|metallic|metalness)(?:[_-]|$)/i.test(basename)) continue;
  const category = directoryCategory ?? categoryFor(`${normalized} ${basename}`);
  const id = slug(path.join(path.dirname(normalized), basename));
  const texture = {
    id,
    name: displayName(basename),
    category,
    baseColorUrl: `/wall-materials/${id}-base.webp`,
    previewUrl: `/wall-materials/${id}-preview.webp`,
    ...defaultsFor(category),
  };
  assets.push({ texture, baseColorPath: source });
}

const ids = new Set();
let sourceBytes = 0;
let optimizedBytes = 0;
let optimizedMapCount = 0;
for (const asset of assets) {
  if (ids.has(asset.texture.id)) throw new Error(`Duplicate wall texture ID: ${asset.texture.id}`);
  ids.add(asset.texture.id);
  const baseOutput = path.join(generatedRoot, `${asset.texture.id}-base.webp`);
  const previewOutput = path.join(generatedRoot, `${asset.texture.id}-preview.webp`);
  for (const input of [asset.baseColorPath, asset.normalPath, asset.roughnessPath].filter(Boolean)) {
    sourceBytes += (await stat(input)).size;
  }
  optimizedBytes += await optimizeImage(asset.baseColorPath, baseOutput);
  optimizedBytes += await optimizeImage(asset.baseColorPath, previewOutput, { preview: true });
  optimizedMapCount += 1;
  for (const [input, output] of [
    [asset.normalPath, path.join(generatedRoot, `${asset.texture.id}-normal.webp`)],
    [asset.roughnessPath, path.join(generatedRoot, `${asset.texture.id}-roughness.webp`)],
  ]) {
    if (!input) continue;
    optimizedBytes += await optimizeImage(input, output, { dataMap: true });
    optimizedMapCount += 1;
  }
}

const serialized = `import type { WallTextureAsset } from "./types";\n\nexport const WALL_TEXTURES: WallTextureAsset[] = ${JSON.stringify(
  assets.map((asset) => asset.texture),
  null,
  2
)};\n`;
await writeFile(manifestPath, serialized);
const mib = (bytes) => `${(bytes / 1024 / 1024).toFixed(2)} MiB`;
console.log(
  `Wall textures: ${assets.length} materials discovered; ${optimizedMapCount} optimized maps and ${assets.length} previews. Source ${mib(sourceBytes)} → runtime ${mib(optimizedBytes)}.`
);
