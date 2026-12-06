// Original low-poly kitchen and bathroom models. Run: node scripts/build-kitchen-bath-models.mjs
import { mkdir, writeFile } from "node:fs/promises";
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";

globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then((result) => { this.result = result; this.onloadend?.(); }); }
};

const surface = (name, color, roughness, metalness = 0, extra = {}) =>
  new T.MeshStandardMaterial({ name, color, roughness, metalness, ...extra });
const porcelain = surface("Glazed warm-white porcelain", "#F4F0E9", 0.22);
const acrylic = surface("Satin mineral-white acrylic", "#ECE9E2", 0.34);
const quartz = surface("Warm ivory honed quartz", "#E5DACC", 0.45);
const oak = surface("Warm natural oak", "#AE7648", 0.68);
const endOak = surface("Muted oak end grain", "#96643F", 0.74);
const sage = surface("Sage lacquer", "#778E80", 0.53);
const darkSage = surface("Dark sage shadow gap", "#546657", 0.70);
const steel = surface("Brushed stainless steel", "#B1BAC1", 0.36, 0.78);
const chrome = surface("Polished chrome", "#B8C4C9", 0.18, 0.88);
const brass = surface("Satin brass", "#BF955B", 0.30, 0.8);
const charcoal = surface("Matte charcoal powder coat", "#272C31", 0.49, 0.16);
const graphite = surface("Graphite joints and rubber", "#363B40", 0.76);
const blackGlass = surface("Black ceramic appliance glass", "#212933", 0.17, 0.18);
const burnerInk = surface("Induction zone markings", "#798795", 0.54);
const display = surface("Ice blue display", "#A7E5EC", 0.35, 0, { emissive: "#84D2DC", emissiveIntensity: 0.45 });
const showerGlass = surface("Clear tempered glass", "#BFDBDF", 0.16, 0, {
  opacity: 0.24, transparent: true, side: T.DoubleSide, depthWrite: false,
});
const glassEdge = surface("Tempered glass polished edge", "#82B7BC", 0.27, 0.13);
const enamel = surface("Terracotta baked enamel", "#AD503A", 0.32, 0.08);
const linen = surface("Woven oat cotton", "#DBCCB3", 0.87);
const shadow = surface("Dark internal recess", "#181F22", 0.82);

let parts;
function part(geometry, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const pose = new T.Object3D();
  pose.position.set(x, y, z);
  pose.rotation.set(rx, ry, rz);
  pose.updateMatrix();
  geometry.applyMatrix4(pose.matrix);
  geometry.deleteAttribute("uv"); // PBR colors only; no texture payloads.
  const bucket = parts.get(material) ?? [];
  bucket.push(geometry);
  parts.set(material, bucket);
}
function box(material, x, y, z, w, h, d, radius = 0) {
  const geometry = radius
    ? new RoundedBoxGeometry(w, h, d, 1, Math.min(radius, w / 2, h / 2, d / 2))
    : new T.BoxGeometry(w, h, d);
  part(geometry, material, x, y, z);
}
function cylinder(material, x, y, z, radius, height, segments = 16, rx = 0) {
  part(new T.CylinderGeometry(radius, radius, height, segments), material, x, y, z, rx);
}
function pipe(material, points, radius, lengthSegments = 14, ringSegments = 8) {
  const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
  part(new T.TubeGeometry(curve, lengthSegments, radius, ringSegments, false), material);
}
function rod(material, a, b, radius = 0.009) {
  const p = new T.Vector3(...a);
  const v = new T.Vector3(...b).sub(p);
  const geometry = new T.CylinderGeometry(radius, radius, v.length(), 10);
  geometry.rotateX(Math.PI / 2);
  const orientation = new T.Matrix4().lookAt(v, new T.Vector3(), new T.Vector3(0, 1, 0));
  geometry.applyMatrix4(orientation);
  part(geometry, material, ...p.addScaledVector(v, 0.5).toArray());
}
function ring(material, x, y, z, radius, tube, upright = false) {
  part(new T.TorusGeometry(radius, tube, 5, 24), material, x, y, z, upright ? 0 : -Math.PI / 2);
}

function handle(material, x, y, z, length, vertical = false) {
  const a = vertical ? [x, y - length / 2, z] : [x - length / 2, y, z];
  const b = vertical ? [x, y + length / 2, z] : [x + length / 2, y, z];
  rod(material, a, b, 0.007);
  for (const [px, py, pz] of [a, b]) rod(material, [px, py, pz - 0.019], [px, py, pz], 0.006);
}

function faucet(x, y, z, metal = chrome, size = 1) {
  cylinder(metal, x, y + 0.008, z, 0.034 * size, 0.016, 16);
  pipe(metal, [[0, 0, 0], [0, 0.16, 0], [0, 0.245, 0.082], [0, 0.234, 0.176], [0, 0.204, 0.192]]
    .map(([a, b, c]) => [x + a * size, y + b * size, z + c * size]), 0.011 * size);
  rod(metal, [x + 0.013, y + 0.071 * size, z], [x + 0.061 * size, y + 0.09 * size, z], 0.006 * size);
}

// Closed shell with a smooth rounded-rectangle perimeter. Profile starts at
// the underside, sweeps up the outside and over the lip, then down the basin.
function vessel(material, rings, x = 0, z = 0, steps = 6) {
  const points = [], indices = [];
  const n = 4 * (steps + 1);
  for (const [y, width, depth, radius] of rings) {
    const cx = width / 2 - radius;
    const cz = depth / 2 - radius;
    const corners = [[cx, cz], [-cx, cz], [-cx, -cz], [cx, -cz]];
    for (let corner = 0; corner < 4; corner++) {
      for (let j = 0; j <= steps; j++) {
        const a = (corner + j / steps) * Math.PI / 2;
        points.push(x + corners[corner][0] + radius * Math.cos(a), y, z + corners[corner][1] + radius * Math.sin(a));
      }
    }
  }
  for (let level = 0; level < rings.length - 1; level++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = level * n + i, b = a + n, c = level * n + j, d = c + n;
      indices.push(a, b, c, b, d, c);
    }
  }
  for (const [level, top] of [[0, false], [rings.length - 1, true]]) {
    const center = points.length / 3;
    points.push(x, rings[level][0], z);
    for (let i = 0; i < n; i++) {
      const a = level * n + i, b = level * n + (i + 1) % n;
      indices.push(center, top ? b : a, top ? a : b);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  part(geometry, material);
}

function bowl(material, x, z, bottom, top, width, depth, radius, lip) {
  vessel(material, [
    [bottom, width * 0.58, depth * 0.58, radius * 0.57],
    [bottom + 0.023, width * 0.73, depth * 0.73, radius * 0.70],
    [top - 0.032, width, depth, radius],
    [top - 0.008, width, depth, radius],
    [top, width - 0.014, depth - 0.014, radius - 0.007],
    [top - 0.004, width - 2 * lip, depth - 2 * lip, radius - lip],
    [top - 0.023, width - 2 * lip - 0.015, depth - 2 * lip - 0.015, radius - lip - 0.005],
    [bottom + 0.065, width * 0.56, depth * 0.56, radius * 0.52],
    [bottom + 0.05, width * 0.52, depth * 0.52, radius * 0.47],
  ], x, z);
}

function door(x, y, z, w, h, finish, grip = brass) {
  box(finish, x, y, z, w, h, 0.024, 0.004);
  handle(grip, x, y + h * 0.31, z + 0.029, Math.min(0.19, w / 2));
}

const fixtures = [
  ["quartz-kitchen-island", [1.80, 0.95, 0.92], () => {
    box(darkSage, 0, 0.05, 0.035, 1.42, 0.10, 0.61);
    box(sage, 0, 0.48, 0.035, 1.55, 0.76, 0.69, 0.011);
    for (const x of [-0.51, 0, 0.51]) {
      door(x, 0.365, 0.388, 0.491, 0.51, sage);
      door(x, 0.737, 0.388, 0.491, 0.203, sage);
    }
    box(quartz, 0, 0.892, 0, 1.80, 0.056, 0.95, 0.015);
    // Oak breakfast-bar backing, visible from the seating side.
    box(endOak, 0, 0.478, -0.324, 1.50, 0.733, 0.038);
    for (let i = -23; i <= 23; i++) box(oak, i * 0.031, 0.478, -0.349, 0.019, 0.727, 0.013);
  }],
  ["french-door-fridge", [0.91, 0.75, 1.82], () => {
    box(charcoal, 0, 0.912, -0.025, 0.91, 1.77, 0.66, 0.025);
    box(shadow, 0, 0.045, 0.013, 0.83, 0.09, 0.64, 0.009);
    for (const x of [-0.227, 0.227]) {
      box(steel, x, 1.196, 0.311, 0.446, 1.216, 0.064, 0.019);
      handle(chrome, x > 0 ? 0.056 : -0.056, 1.247, 0.366, 0.52, true);
    }
    box(steel, 0, 0.323, 0.31, 0.90, 0.505, 0.065, 0.017);
    handle(chrome, 0, 0.478, 0.369, 0.64);
    box(blackGlass, 0.276, 1.44, 0.345, 0.142, 0.112, 0.008, 0.008);
    for (const x of [0.244, 0.28, 0.316]) box(display, x, 1.45, 0.351, 0.019, 0.003, 0.002);
    box(display, 0.28, 1.426, 0.351, 0.040, 0.003, 0.002);
  }],
  ["induction-range", [0.60, 0.66, 0.91], () => {
    box(charcoal, 0, 0.472, -0.026, 0.59, 0.814, 0.584, 0.013);
    box(graphite, 0, 0.037, -0.017, 0.553, 0.075, 0.58);
    box(steel, 0, 0.823, 0.279, 0.593, 0.082, 0.037, 0.009);
    box(blackGlass, 0, 0.893, -0.006, 0.60, 0.033, 0.63, 0.009);
    for (const [x, z, r] of [[-0.15, -0.143, 0.086], [0.155, -0.143, 0.093], [-0.15, 0.121, 0.111], [0.155, 0.121, 0.073]]) {
      ring(burnerInk, x, 0.910, z, r, 0.0017);
      box(burnerInk, x, 0.910, z, 0.028, 0.001, 0.002);
      box(burnerInk, x, 0.910, z, 0.002, 0.001, 0.028);
    }
    for (const x of [-0.217, -0.129, 0.129, 0.217]) cylinder(steel, x, 0.822, 0.307, 0.024, 0.022, 16, Math.PI / 2);
    box(blackGlass, 0, 0.826, 0.300, 0.125, 0.035, 0.006, 0.003);
    box(display, 0, 0.828, 0.304, 0.053, 0.004, 0.002);
    box(steel, 0, 0.471, 0.274, 0.592, 0.590, 0.046, 0.012);
    box(blackGlass, 0, 0.473, 0.301, 0.520, 0.472, 0.016, 0.015);
    box(graphite, 0, 0.469, 0.311, 0.400, 0.314, 0.004, 0.011);
    handle(steel, 0, 0.704, 0.335, 0.489);
    box(steel, 0, 0.118, 0.274, 0.578, 0.091, 0.044, 0.008);
  }],
  ["farmhouse-sink-cabinet", [0.97, 0.65, 1.14], () => {
    box(endOak, 0, 0.05, -0.025, 0.83, 0.10, 0.53);
    box(oak, 0, 0.389, -0.031, 0.91, 0.618, 0.55, 0.009);
    for (const x of [-0.232, 0.232]) door(x, 0.403, 0.254, 0.443, 0.578, oak, charcoal);
    box(quartz, 0, 0.885, -0.283, 0.97, 0.044, 0.103, 0.008);
    for (const x of [-0.434, 0.434]) box(quartz, x, 0.885, -0.006, 0.100, 0.044, 0.57, 0.006);
    vessel(porcelain, [
      [0.696, 0.708, 0.452, 0.033], [0.706, 0.752, 0.493, 0.048],
      [0.874, 0.772, 0.553, 0.055], [0.901, 0.772, 0.553, 0.055],
      [0.913, 0.753, 0.533, 0.047], [0.906, 0.699, 0.479, 0.048],
      [0.875, 0.682, 0.451, 0.050], [0.758, 0.638, 0.394, 0.062],
      [0.751, 0.595, 0.342, 0.055],
    ], 0, 0.037);
    cylinder(chrome, 0, 0.754, 0.025, 0.030, 0.007);
    cylinder(shadow, 0, 0.759, 0.025, 0.018, 0.003);
    faucet(0, 0.907, -0.276, brass, 0.94);
  }],
  ["countertop-stand-mixer", [0.26, 0.40, 0.37], () => {
    box(graphite, 0, 0.012, 0, 0.252, 0.024, 0.365, 0.012);
    box(enamel, 0, 0.035, 0, 0.26, 0.048, 0.40, 0.024);
    box(enamel, 0, 0.179, -0.132, 0.113, 0.274, 0.111, 0.039);
    box(enamel, 0, 0.319, -0.023, 0.160, 0.092, 0.316, 0.042);
    box(steel, 0, 0.322, 0.134, 0.074, 0.043, 0.012, 0.008);
    cylinder(steel, 0, 0.270, 0.047, 0.022, 0.027);
    rod(chrome, [0, 0.26, 0.042], [0, 0.192, 0.042], 0.004);
    for (const x of [-0.015, 0.015]) pipe(chrome, [[0, 0.213, 0.042], [x, 0.184, 0.037], [0, 0.176, 0.042]], 0.002, 6, 6);
    vessel(steel, [
      [0.062, 0.113, 0.113, 0.054], [0.078, 0.134, 0.134, 0.065], [0.139, 0.191, 0.191, 0.093],
      [0.21, 0.218, 0.218, 0.107], [0.217, 0.215, 0.215, 0.105],
      [0.215, 0.204, 0.204, 0.100], [0.144, 0.179, 0.179, 0.088], [0.079, 0.104, 0.104, 0.05],
    ], 0, 0.056);
    pipe(steel, [[0.095, 0.186, 0.067], [0.126, 0.188, 0.067], [0.127, 0.117, 0.067], [0.071, 0.108, 0.067]], 0.007);
    box(charcoal, 0.082, 0.311, -0.081, 0.013, 0.016, 0.038, 0.003);
  }],
  ["rimless-close-coupled-toilet", [0.40, 0.67, 0.81], () => {
    box(porcelain, 0, 0.597, -0.229, 0.37, 0.367, 0.185, 0.022);
    box(porcelain, 0, 0.789, -0.229, 0.382, 0.034, 0.195, 0.016);
    cylinder(chrome, 0, 0.806, -0.229, 0.025, 0.009);
    cylinder(steel, 0, 0.812, -0.229, 0.013, 0.004);
    vessel(porcelain, [
      [0, 0.254, 0.439, 0.105], [0.028, 0.267, 0.438, 0.11], [0.13, 0.241, 0.357, 0.105],
      [0.245, 0.303, 0.400, 0.146], [0.335, 0.384, 0.465, 0.181], [0.389, 0.394, 0.474, 0.191],
      [0.405, 0.390, 0.470, 0.19], [0.402, 0.309, 0.385, 0.15], [0.314, 0.251, 0.31, 0.12],
      [0.265, 0.137, 0.173, 0.064],
    ], 0, 0.082);
    box(graphite, 0, 0.407, -0.1, 0.175, 0.018, 0.059, 0.008);
    // Rounded seat/lid outline rather than an oversized rectangular slab.
    vessel(acrylic, [
      [0.409, 0.367, 0.456, 0.179], [0.418, 0.396, 0.475, 0.192],
      [0.447, 0.391, 0.465, 0.19], [0.452, 0.365, 0.438, 0.178],
    ], 0, 0.082);
  }],
  ["floating-oak-vanity", [0.91, 0.50, 0.52], () => {
    box(endOak, 0, 0.136, -0.014, 0.886, 0.272, 0.451, 0.01);
    for (const x of [-0.428, 0.428]) box(oak, x, 0.317, -0.014, 0.030, 0.09, 0.451, 0.003);
    box(endOak, 0, 0.317, -0.227, 0.826, 0.09, 0.025);
    door(0, 0.097, 0.223, 0.868, 0.174, oak, brass);
    door(0, 0.293, 0.223, 0.868, 0.190, oak, brass);
    vessel(porcelain, [
      [0.357, 0.90, 0.474, 0.025], [0.373, 0.910, 0.488, 0.028], [0.403, 0.910, 0.488, 0.028],
      [0.411, 0.890, 0.469, 0.026], [0.409, 0.623, 0.347, 0.073],
      [0.396, 0.598, 0.318, 0.071], [0.294, 0.489, 0.224, 0.064], [0.287, 0.442, 0.186, 0.058],
    ], 0, -0.004);
    cylinder(chrome, 0, 0.291, -0.023, 0.022, 0.007);
    cylinder(shadow, 0, 0.296, -0.023, 0.010, 0.004);
    cylinder(brass, 0, 0.419, -0.199, 0.022, 0.017);
    pipe(brass, [[0, 0.42, -0.201], [0, 0.489, -0.200], [0, 0.508, -0.153], [0, 0.499, -0.107]], 0.009, 12);
    rod(brass, [0.008, 0.444, -0.198], [0.040, 0.459, -0.197], 0.004);
  }],
  ["freestanding-soaking-tub", [1.70, 0.80, 0.62], () => {
    box(graphite, 0, 0.036, -0.012, 0.986, 0.066, 0.405, 0.022);
    bowl(acrylic, 0, 0, 0.046, 0.551, 1.70, 0.80, 0.38, 0.044);
    cylinder(chrome, -0.350, 0.099, 0, 0.025, 0.008);
    cylinder(shadow, -0.350, 0.104, 0, 0.011, 0.003);
    // A stubby rim-mount tap keeps the model footprint clean.
    pipe(brass, [[-0.468, 0.531, -0.36], [-0.468, 0.589, -0.35], [-0.468, 0.607, -0.299], [-0.468, 0.585, -0.236]], 0.010, 14);
    cylinder(brass, -0.522, 0.556, -0.35, 0.019, 0.02);
  }],
  ["frameless-corner-shower", [0.95, 0.95, 2.01], () => {
    vessel(acrylic, [
      [0, 0.919, 0.919, 0.021], [0.015, 0.950, 0.950, 0.029], [0.048, 0.950, 0.950, 0.029],
      [0.054, 0.937, 0.937, 0.024], [0.048, 0.847, 0.847, 0.029],
      [0.025, 0.796, 0.796, 0.040],
    ]);
    cylinder(chrome, -0.25, 0.029, -0.235, 0.051, 0.008);
    for (const i of [-2, -1, 0, 1, 2]) box(shadow, -0.25 + i * 0.013, 0.034, -0.235, 0.003, 0.001, 0.059 - Math.abs(i) * 0.008);
    box(showerGlass, -0.447, 1.024, 0, 0.009, 1.938, 0.883);
    box(glassEdge, -0.447, 1.027, -0.438, 0.011, 1.940, 0.009);
    box(showerGlass, -0.276, 1.024, 0.444, 0.329, 1.938, 0.009);
    box(showerGlass, 0.174, 1.024, 0.444, 0.543, 1.938, 0.009);
    for (const x of [-0.111, -0.098, 0.444]) box(glassEdge, x, 1.021, 0.445, 0.008, 1.945, 0.010);
    box(charcoal, -0.449, 1.987, 0, 0.023, 0.026, 0.910, 0.003);
    box(charcoal, 0, 1.987, 0.449, 0.914, 0.026, 0.023, 0.003);
    for (const y of [0.205, 1.775]) box(charcoal, -0.102, y, 0.451, 0.073, 0.045, 0.018, 0.004);
    handle(charcoal, -0.032, 1.062, 0.475, 0.208, true);
    rod(chrome, [-0.218, 0.98, -0.417], [-0.218, 1.853, -0.417], 0.012);
    pipe(chrome, [[-0.218, 1.798, -0.417], [-0.218, 1.9, -0.417], [-0.218, 1.901, -0.241], [-0.218, 1.874, -0.228]], 0.012);
    cylinder(chrome, -0.218, 1.856, -0.229, 0.097, 0.022, 24);
    cylinder(blackGlass, -0.218, 1.843, -0.229, 0.088, 0.006, 24);
    cylinder(chrome, -0.218, 1.026, -0.419, 0.044, 0.039, 16, Math.PI / 2);
  }],
  ["heated-towel-ladder", [0.56, 0.125, 0.98], () => {
    for (const x of [-0.257, 0.257]) {
      cylinder(charcoal, x, 0.49, 0, 0.018, 0.98);
      for (const y of [0.144, 0.815]) {
        rod(charcoal, [x, y, -0.067], [x, y, 0], 0.015);
        cylinder(charcoal, x, y, -0.059, 0.028, 0.012, 16, Math.PI / 2);
      }
    }
    for (const y of [0.087, 0.147, 0.207, 0.335, 0.395, 0.455, 0.618, 0.678, 0.808, 0.868, 0.928]) {
      rod(charcoal, [-0.253, y, 0.004], [0.253, y, 0.004], 0.010);
    }
    box(linen, 0.029, 0.719, 0.029, 0.315, 0.305, 0.026, 0.012);
    box(linen, 0.029, 0.751, -0.007, 0.314, 0.238, 0.022, 0.008);
    box(shadow, 0.029, 0.579, 0.044, 0.31, 0.005, 0.003);
    box(linen, 0.029, 0.577, 0.045, 0.309, 0.002, 0.004);
    for (const x of [-0.046, 0.077]) box(linen, x, 0.713, 0.042, 0.022, 0.268, 0.008, 0.004);
  }],
];

const output = new URL("../public/models/furniture/kitchen-bath/", import.meta.url);
await mkdir(output, { recursive: true });
await writeFile(new URL("license.txt", output),
  "Original EK Planner procedural fixture models. No third-party meshes, brands, or texture files.\n");
const exporter = new GLTFExporter();
for (const [id, [width, depth, height], build] of fixtures) {
  parts = new Map();
  build();
  const group = new T.Group();
  group.name = id;
  for (const [material, list] of parts) {
    const expanded = list.map((g) => g.index ? g.toNonIndexed() : g);
    const merged = mergeGeometries(expanded);
    if (!merged) throw new Error(`Failed to merge ${id}: ${material.name}`);
    const geometry = mergeVertices(merged, 1e-5);
    const mesh = new T.Mesh(geometry, material);
    mesh.name = material.name;
    group.add(mesh);
    new Set([...list, ...expanded, merged]).forEach((g) => g.dispose());
  }
  // Native model size matches the catalog, with a floor-aligned origin.
  const bounds = new T.Box3().setFromObject(group);
  const center = bounds.getCenter(new T.Vector3());
  const size = bounds.getSize(new T.Vector3());
  let triangles = 0;
  for (const { geometry } of group.children) {
    geometry.translate(-center.x, -bounds.min.y, -center.z);
    geometry.scale(width / size.x, height / size.y, depth / size.z);
    triangles += geometry.index.count / 3;
  }
  const data = await exporter.parseAsync(group, { binary: true });
  if (triangles > 6500 || data.byteLength > 230 * 1024) throw new Error(`${id} exceeds the asset budget (${triangles} triangles, ${data.byteLength} bytes)`);
  await writeFile(new URL(id + ".glb", output), Buffer.from(data));
  console.log(`${id}: ${triangles} triangles, ${(data.byteLength / 1024).toFixed(1)} KiB`);
  group.children.forEach(({ geometry }) => geometry.dispose());
}

