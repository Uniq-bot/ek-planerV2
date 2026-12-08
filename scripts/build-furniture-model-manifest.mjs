import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const publicDir = fileURLToPath(new URL("../public/", import.meta.url));
const output = new URL("../lib/furniture/modelManifest.json", import.meta.url);
const manifest = {};

function listModels(dir) {
  return readdirSync(resolve(publicDir, dir), { withFileTypes: true })
    .flatMap((entry) => {
      const name = dir + "/" + entry.name;
      if (entry.isDirectory()) return listModels(name);
      return /\.(gltf|glb)$/i.test(name) ? [name] : [];
    });
}

for (const model of ["models/furniture", "models/outdoor"].flatMap(listModels).sort()) {
  const modelPath = "/" + model.split("/").map(encodeURIComponent).join("/");
  const entry = readFileSync(resolve(publicDir, model));
  // Read the JSON chunk of both formats so external resources are never missed.
  const json = JSON.parse(model.endsWith(".glb") ? entry.subarray(20, 20 + entry.readUInt32LE(12)) : entry);
  const base = new URL(modelPath, "https://models.invalid");
  const resources = Array.from(new Set([...(json.buffers ?? []), ...(json.images ?? [])]
    .map(({ uri }) => uri)
    .filter((uri) => uri && !uri.startsWith("data:"))
    .map((uri) => {
      const url = new URL(uri, base);
      if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname.slice(0, base.pathname.lastIndexOf("/") + 1)) || url.search || url.hash) {
        throw new Error("Expected a local model dependency: " + uri);
      }
      return url.pathname;
    }))).sort();
  const hash = createHash("sha256").update(entry);
  for (const resource of resources) {
    hash.update(resource + "\0");
    hash.update(readFileSync(resolve(publicDir, "." + decodeURIComponent(resource))));
  }
  manifest[modelPath] = { version: hash.digest("hex").slice(0, 20), resources };
}

const contents = JSON.stringify(manifest, null, 2) + "\n";
if (process.argv.includes("--check")) {
  if (readFileSync(output, "utf8") !== contents) throw new Error("Furniture manifest is stale. Run npm run models:manifest.");
} else {
  let previous;
  try { previous = readFileSync(output, "utf8"); } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  if (previous !== contents) writeFileSync(output, contents);
}
