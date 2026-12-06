// Export one of the procedural landscape trees for the Furnish catalog.
import { readFile, mkdir, writeFile } from "node:fs/promises";
import * as T from "three";
import ts from "typescript";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";

globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((result) => { this.result = result; this.onloadend?.(); });
  }
};

const source = await readFile(new URL("../lib/3d/treeMesh.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const { buildTreeMesh } = await import("data:text/javascript," + encodeURIComponent(outputText));
const tree = new T.Group();
tree.name = "Garden Shade Tree";
for (const [part, { positions, colors, indices }] of Object.entries(buildTreeMesh(4))) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  // RGBA bytes preserve the vertex tint with less data than float colors.
  const rgba = new Uint8Array(colors.length / 3 * 4);
  for (let i = 0; i < rgba.length / 4; i++) {
    for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.round(colors[i * 3 + c] * 255);
    rgba[i * 4 + 3] = 255;
  }
  geometry.setAttribute("color", new T.Uint8BufferAttribute(rgba, 4, true));
  geometry.setIndex(indices);
  geometry.scale(3.4, 4.5, 3.3);
  geometry.computeVertexNormals();
  const wood = part === "wood";
  const material = new T.MeshStandardMaterial({
    name: wood ? "Weathered bark" : "Green foliage",
    color: wood ? "#FFFFFF" : "#638747",
    vertexColors: true,
    side: wood ? T.FrontSide : T.DoubleSide,
    roughness: wood ? 0.97 : 0.86,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = material.name;
  tree.add(mesh);
}

const output = new URL("../public/models/outdoor/garden-shade-tree/", import.meta.url);
await mkdir(output, { recursive: true });
await writeFile(new URL("license.txt", output), "Original procedural EK Planner landscape model. No third-party mesh or textures.\n");
const artifact = await new GLTFExporter().parseAsync(tree, { binary: true });
if (artifact.byteLength > 450 * 1024) throw new Error("Garden shade tree exceeds the model size budget.");
await writeFile(new URL("garden-shade-tree.glb", output), Buffer.from(artifact));
console.log("Garden shade tree: " + Math.round(artifact.byteLength / 1024) + " KiB");
