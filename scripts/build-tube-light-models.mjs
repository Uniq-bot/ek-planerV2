// Rebuild the original tube light GLBs and their independent catalog previews.
import { mkdir, writeFile } from "node:fs/promises";
import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial } from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";

globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((result) => { this.result = result; this.onloadend?.(); });
  }
};

const shell = new MeshStandardMaterial({ color: "#eff1ec", roughness: 0.56, metalness: 0.15 });
const endCap = new MeshStandardMaterial({ color: "#5b6267", roughness: 0.55 });
function diffuser(color) {
  return new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8, roughness: 0.4 });
}

function box(group, material, [width, height, depth], [x, y, z]) {
  const part = new Mesh(new BoxGeometry(width, height, depth), material);
  part.position.set(x, y, z);
  group.add(part);
}

function roundTube(group, z, y, length, radius, material) {
  const part = new Mesh(new CylinderGeometry(radius, radius, length, 16), material);
  part.position.set(0, y, z);
  part.rotation.z = Math.PI / 2;
  group.add(part);
}

const fixtures = [
  {
    id: "compact-led-tube",
    icon: '<rect x="38" y="29" width="84" height="15" rx="5" fill="#64748b"/><path d="M44 37h72" stroke="#ffedbf" stroke-width="7" stroke-linecap="round"/>',
    build(group) {
      box(group, shell, [0.6, 0.012, 0.048], [0, 0.039, 0]);
      roundTube(group, 0, 0.014, 0.544, 0.014, diffuser("#FFEFD9"));
      for (const x of [-0.282, 0.282]) box(group, endCap, [0.036, 0.027, 0.032], [x, 0.016, 0]);
    },
  },
  {
    id: "twin-led-tube",
    icon: '<rect x="18" y="20" width="124" height="37" rx="5" fill="#64748b"/><path d="M27 31h106M27 46h106" stroke="#fff8e9" stroke-width="7" stroke-linecap="round"/>',
    build(group) {
      box(group, shell, [1.2, 0.017, 0.135], [0, 0.0565, 0]);
      for (const z of [-0.035, 0.035]) {
        roundTube(group, z, 0.016, 1.11, 0.016, diffuser("#FFF5E7"));
        for (const x of [-0.578, 0.578]) box(group, endCap, [0.044, 0.040, 0.037], [x, 0.021, z]);
      }
    },
  },
  {
    id: "diffused-led-tube",
    icon: '<rect x="13" y="28" width="134" height="20" rx="3" fill="#475569"/><rect x="20" y="33" width="120" height="10" rx="2" fill="#def1ff"/>',
    build(group) {
      box(group, endCap, [1.5, 0.024, 0.078], [0, 0.043, 0]);
      box(group, diffuser("#E6F1FF"), [1.46, 0.031, 0.067], [0, 0.0155, 0]);
      for (const x of [-0.74, 0.74]) box(group, endCap, [0.020, 0.031, 0.078], [x, 0.0155, 0]);
    },
  },
];

const models = new URL("../public/models/furniture/tube-lights/", import.meta.url);
const previews = new URL("../public/models/furniture/previews/", import.meta.url);
await mkdir(models, { recursive: true });
await mkdir(previews, { recursive: true });
await writeFile(new URL("license.txt", models), "Original procedural fixtures for EK Planner. No third-party models or textures are included.\n");
for (const { id, icon, build } of fixtures) {
  const group = new Group();
  group.name = id;
  build(group);
  const data = await new GLTFExporter().parseAsync(group, { binary: true });
  await writeFile(new URL(id + ".glb", models), Buffer.from(data));
  await writeFile(new URL(id + ".svg", previews), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 76"><rect width="160" height="76" rx="9" fill="#e2e8f0"/>${icon}</svg>\n`);
}
