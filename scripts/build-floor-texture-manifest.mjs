import { inflateRawSync } from "node:zlib";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const sourceRoot = path.join(root, "public", "textures", "floor_textures");
const outputRoot = path.join(root, "public", "floor-materials");
const manifestPath = path.join(root, "lib", "floorTextures", "manifest.generated.ts");

function zipEntries(archive) {
  let endRecord = -1;
  const searchStart = Math.max(0, archive.length - 65_557);
  for (let offset = archive.length - 22; offset >= searchStart; offset -= 1) {
    if (archive.readUInt32LE(offset) === 0x06054b50) {
      endRecord = offset;
      break;
    }
  }
  if (endRecord < 0) throw new Error("ZIP end record was not found.");

  const entryCount = archive.readUInt16LE(endRecord + 10);
  let cursor = archive.readUInt32LE(endRecord + 16);
  const entries = [];
  for (let index = 0; index < entryCount; index += 1) {
    if (archive.readUInt32LE(cursor) !== 0x02014b50) throw new Error("Invalid ZIP directory entry.");
    const method = archive.readUInt16LE(cursor + 10);
    const compressedSize = archive.readUInt32LE(cursor + 20);
    const fileNameLength = archive.readUInt16LE(cursor + 28);
    const extraLength = archive.readUInt16LE(cursor + 30);
    const commentLength = archive.readUInt16LE(cursor + 32);
    const localHeaderOffset = archive.readUInt32LE(cursor + 42);
    const name = archive.toString("utf8", cursor + 46, cursor + 46 + fileNameLength);
    entries.push({ name, method, compressedSize, localHeaderOffset });
    cursor += 46 + fileNameLength + extraLength + commentLength;
  }
  return entries;
}

function readZipEntry(archive, entry) {
  const header = entry.localHeaderOffset;
  if (archive.readUInt32LE(header) !== 0x04034b50) throw new Error(`Invalid ZIP file header for ${entry.name}.`);
  const fileNameLength = archive.readUInt16LE(header + 26);
  const extraLength = archive.readUInt16LE(header + 28);
  const dataStart = header + 30 + fileNameLength + extraLength;
  const compressed = archive.subarray(dataStart, dataStart + entry.compressedSize);
  if (entry.method === 0) return compressed;
  if (entry.method === 8) return inflateRawSync(compressed);
  throw new Error(`Unsupported ZIP compression method ${entry.method} for ${entry.name}.`);
}

function slug(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function displayName(value) {
  return value.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()).trim();
}

function roughnessFor(id) {
  if (id.includes("tile")) return 0.32;
  if (id.includes("slate") || id.includes("rock")) return 0.78;
  return 0.68;
}

// Accept both downloaded archives and extracted glTF material folders.
async function discoverSources(folder) {
  const sources = [];
  for (const entry of (await readdir(folder, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const file = path.join(folder, entry.name);
    if (entry.isDirectory()) sources.push(...await discoverSources(file));
    else if (/\.gltf(?:\.zip)?$/i.test(entry.name)) sources.push(file);
  }
  return sources;
}
const sources = await discoverSources(sourceRoot);
if (sources.length === 0) throw new Error(`No floor texture sources found in ${sourceRoot}.`);
await mkdir(outputRoot, { recursive: true });

const assets = [];
let sourceBytes = 0;
let outputBytes = 0;
for (const sourcePath of sources) {
  const sourceName = path.basename(sourcePath);
  const archiveBase = sourceName.replace(/\.gltf(?:\.zip)?$/i, "").replace(/_2k$/i, "");
  const id = slug(archiveBase);
  if (assets.some((asset) => asset.id === id)) throw new Error(`Duplicate floor material: ${id}`);
  const category = path.relative(sourceRoot, sourcePath).split(path.sep).includes("outdoor_floor_textures") ? "outdoor" : "indoor";
  let sourceImage;
  if (/\.zip$/i.test(sourceName)) {
    const archive = await readFile(sourcePath);
    const diffuseEntry = zipEntries(archive).find((entry) => /(?:^|\/)textures\/[^/]*_diff(?:_2k)?\.(?:jpe?g|png|webp)$/i.test(entry.name));
    if (!diffuseEntry) throw new Error(`No diffuse texture in ${sourceName}`);
    sourceImage = readZipEntry(archive, diffuseEntry);
  } else {
    const gltf = JSON.parse(await readFile(sourcePath, "utf8"));
    const textureIndex = gltf.materials?.[0]?.pbrMetallicRoughness?.baseColorTexture?.index;
    const imageIndex = gltf.textures?.[textureIndex]?.source;
    const uri = gltf.images?.[imageIndex]?.uri;
    if (!uri) throw new Error(`No base color image in ${sourceName}`);
    sourceImage = uri.startsWith("data:")
      ? Buffer.from(uri.slice(uri.indexOf(",") + 1), "base64")
      : await readFile(path.resolve(path.dirname(sourcePath), decodeURIComponent(uri)));
  }
  const basePath = path.join(outputRoot, `${id}-base.webp`);
  const previewPath = path.join(outputRoot, `${id}-preview.webp`);
  await sharp(sourceImage).rotate().resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true }).webp({ quality: 88, effort: 5 }).toFile(basePath);
  await sharp(sourceImage).rotate().resize({ width: 192, height: 192, fit: "inside", withoutEnlargement: true }).webp({ quality: 78, effort: 5 }).toFile(previewPath);
  sourceBytes += sourceImage.byteLength;
  outputBytes += (await stat(basePath)).size + (await stat(previewPath)).size;
  assets.push({
    id,
    name: displayName(archiveBase),
    category,
    baseColorUrl: `/floor-materials/${id}-base.webp`,
    previewUrl: `/floor-materials/${id}-preview.webp`,
    defaultRoughness: category === "outdoor" ? 0.92 : roughnessFor(id),
  });
}

const serialized = `import type { FloorTextureAsset } from "./types";\n\nexport const FLOOR_TEXTURES: FloorTextureAsset[] = ${JSON.stringify(assets, null, 2)};\n`;
await writeFile(manifestPath, serialized);
const mib = (bytes) => `${(bytes / 1024 / 1024).toFixed(2)} MiB`;
console.log(`Floor textures: ${assets.length} materials discovered. Source ${mib(sourceBytes)} → runtime ${mib(outputBytes)}.`);
