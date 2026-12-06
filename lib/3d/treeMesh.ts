// Shared, seed-stable tree geometry in a 1 × 1 × 1 envelope.
type Vec = [number, number, number];
type MeshData = { positions: number[]; colors: number[]; indices: number[] };
export const TREE_VARIANTS = 5;

const UP: Vec = [0, 1, 0];
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: Vec, b: number): Vec => [a[0] * b, a[1] * b, a[2] * b];
const cross = (a: Vec, b: Vec): Vec => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const normalize = (a: Vec): Vec => mul(a, 1 / (Math.hypot(...a) || 1));
const lerp = (a: Vec, b: Vec, t: number): Vec => add(a, mul(sub(b, a), t));
const direction = (angle: number): Vec => [Math.cos(angle), 0, Math.sin(angle)];
const mesh = (): MeshData => ({ positions: [], colors: [], indices: [] });
const unit = (v: number) => Math.min(1, Math.max(0, v));

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) | 0;
    let x = Math.imul(s ^ (s >>> 15), s | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

export function treeVariantFor(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  return ((hash ^ (hash >>> 2)) >>> 0) % TREE_VARIANTS;
}

function vertex(out: MeshData, position: Vec, color: Vec) {
  const id = out.positions.length / 3;
  out.positions.push(...position);
  out.colors.push(...color.map(unit));
  return id;
}

export function buildTreeMesh(variant: number) {
  const random = rng(617521 + variant * 17431);
  const range = (a: number, b: number) => a + (b - a) * random();
  const wood = mesh(), leaves = mesh();
  const paleBark = variant === 1;
  const lean = direction(range(0, Math.PI * 2));
  const spread = [1.0, 0.79, 1.12, 1.02, 0.93][variant] ?? 1;
  const foliageSize = [1.0, 0.88, 1.12, 0.95, 1.13][variant] ?? 1;
  // Keep the trunk rising through the crown rather than ending underneath it.
  const trunk: Vec[] = [
    [0, 0, 0], mul(UP, 0.07), add(mul(lean, 0.014), mul(UP, 0.25)),
    add(mul(lean, 0.005), mul(UP, 0.45)), add(mul(lean, -0.030), mul(UP, 0.63)),
    add(mul(lean, 0.030), mul(UP, 0.79)), add(mul(lean, 0.069), mul(UP, 0.94)),
  ];

  function branch(line: Vec[], taper: number[], sides: number, main = false) {
    const start = wood.positions.length / 3;
    const grooves = Array.from({ length: sides }, () => range(0.83, 1.13));
    const light = grooves.map(() => range(0.63, 1.35));
    for (let ring = 0; ring < line.length; ring++) {
      const axis = normalize(sub(line[Math.min(ring + 1, line.length - 1)], line[Math.max(0, ring - 1)]));
      const a = normalize(cross(axis, Math.abs(axis[1]) > 0.96 ? [1, 0, 0] : UP));
      const b = cross(axis, a);
      for (let side = 0; side < sides; side++) {
        const t = side * Math.PI * 2 / sides;
        const fluting = main ? grooves[side] * range(0.91, 1.09) : range(0.88, 1.07);
        const offset = mul(add(mul(a, Math.cos(t)), mul(b, Math.sin(t))), taper[ring] * fluting);
        const barkShade = light[side] * range(0.78, 1.12);
        const bark: Vec = paleBark
          ? (barkShade < 0.68 ? [0.19, 0.163, 0.126] : mul([0.52, 0.463, 0.36], barkShade))
          : mul([0.177, 0.102, 0.056], barkShade * (0.96 + ring * 0.022));
        vertex(wood, add(line[ring], offset), bark);
      }
    }
    for (let r = 0; r < line.length - 1; r++) {
      for (let s = 0; s < sides; s++) {
        const a = start + r * sides + s, b = start + r * sides + (s + 1) % sides;
        wood.indices.push(a, b, a + sides, b, b + sides, a + sides);
      }
    }
    const tip = start + (line.length - 1) * sides;
    for (let s = 1; s < sides - 1; s++) wood.indices.push(tip, tip + s, tip + s + 1);
  }
  const rootRadius = paleBark ? 0.030 : 0.041;
  branch(trunk, [rootRadius * 1.62, rootRadius, 0.034, 0.025, 0.017, 0.010, 0.002], 11, true);

  for (let root = 0; root < 6; root++) {
    const radial = direction(root * 1.045 + range(-0.34, 0.34));
    const reach = range(0.074, 0.13);
    const outside = mul(radial, reach);
    branch([[0, range(0.013, 0.025), 0], add(mul(outside, 0.55), [0, 0.010, 0]), outside],
      [0.021, 0.011, 0.0013], 5);
  }

  function onTrunk(y: number): Vec {
    const i = trunk.findIndex((point) => point[1] >= y);
    const previous = trunk[i - 1], next = trunk[i];
    return lerp(previous, next, (y - previous[1]) / (next[1] - previous[1]));
  }

  function leaf(center: Vec, facing: Vec, length: number, width: number, hue: number) {
    const heading = normalize(facing);
    const right = normalize(cross(heading, [range(-0.6, 0.6), 1, range(-0.6, 0.6)]));
    const cupping = normalize(cross(right, heading));
    const back = add(center, mul(heading, -length * 0.47));
    const front = add(center, mul(heading, length * 0.53));
    const tip = add(front, mul(cupping, -length * range(0.06, 0.22)));
    const shoulder = add(center, mul(heading, length * 0.03));
    const ridge = add(shoulder, mul(cupping, length * 0.11));
    const twigShade = range(0.58, 1.0);
    const shade: Vec = [twigShade * hue, twigShade * range(0.92, 1.13), twigShade * (1.25 - hue * 0.29)];
    const start = vertex(leaves, back, mul(shade, 0.78));
    vertex(leaves, add(shoulder, mul(right, width)), shade);
    vertex(leaves, tip, mul(shade, 1.17));
    vertex(leaves, add(shoulder, mul(right, -width)), mul(shade, 0.90));
    vertex(leaves, ridge, mul(shade, 1.15));
    leaves.indices.push(start, start + 1, start + 4, start + 1, start + 2, start + 4,
      start + 2, start + 3, start + 4, start + 3, start, start + 4);
  }

  function spray(pivot: Vec, trend: Vec, radius: number, count: number) {
    const hue = range(0.71, 1.27);
    for (let i = 0; i < count; i++) {
      const azimuth = i * GOLDEN_ANGLE + range(-0.57, 0.57);
      const lift = range(-1.0, 1.0);
      const push = Math.sqrt(Math.max(0, 1 - lift * lift));
      const dist = radius * Math.cbrt(random());
      const point = add(pivot, [Math.cos(azimuth) * push * dist, lift * dist * 0.57, Math.sin(azimuth) * push * dist]);
      const facing = add(mul(direction(azimuth), 0.74), add(mul(trend, 0.39), mul(UP, range(-0.75, 0.39))));
      const length = range(0.021, 0.049) * foliageSize;
      leaf(point, facing, length, length * range(0.27, 0.43), hue);
    }
  }

  const spin = range(0, Math.PI * 2);
  for (let limb = 0; limb < 12; limb++) {
    const t = limb / 11;
    const y = 0.291 + t * 0.51 + range(-0.014, 0.014);
    const start = onTrunk(y);
    const angle = spin + limb * GOLDEN_ANGLE + range(-0.28, 0.28);
    const radial = direction(angle);
    const across = direction(angle + Math.PI / 2);
    const crown = (0.69 + Math.sin(Math.PI * (t * 0.94 + 0.02)) * 0.35) * (1 - t * 0.49);
    const reach = range(0.29, 0.385) * crown * spread;
    const elbow = add(start, add(mul(radial, reach * 0.37), [0, range(0.05, 0.10), 0]));
    const forearm = add(start, add(mul(radial, reach * 0.73), [0, range(0.12, 0.20), 0]));
    const tip = add(add(start, mul(radial, reach)), [0, range(0.18, 0.25) * (1 - t * 0.34), 0]);
    const thickness = range(0.011, 0.022) * (1 - 0.60 * t);
    branch([start, elbow, forearm, tip], [thickness, thickness * 0.69, thickness * 0.34, 0.0013], 7);

    for (let shoot = 0; shoot < 5; shoot++) {
      const fraction = shoot / 4;
      const foot = fraction <= 0.5 ? lerp(elbow, forearm, fraction * 2) : lerp(forearm, tip, (fraction - 0.5) * 2);
      const side = shoot % 2 ? -1 : 1;
      const fork = add(foot, add(mul(across, side * range(0.022, 0.067)), mul(UP, range(0.024, 0.046))));
      const end = add(fork, add(mul(radial, range(0.028, 0.075) * spread), mul(UP, range(0.025, 0.092))));
      const gauge = thickness * range(0.22, 0.40) * (1 - 0.45 * fraction);
      branch([foot, fork, end], [gauge, gauge * 0.58, 0.0009], 5);
      for (let twig = 0; twig < 3; twig++) {
        const base = lerp(fork, end, twig / 2);
        const dir = normalize(add(radial, mul(across, (twig - 0.92) * range(0.5, 1.6))));
        const head = add(base, add(mul(dir, range(0.018, 0.063)), mul(UP, range(-0.021, 0.052))));
        branch([base, head], [0.0016, 0.00055], 4);
        spray(head, dir, range(0.043, 0.090) * (1 - t * 0.10), 10 + (twig % 2));
      }
    }
  }
  for (let topper = 0; topper < 6; topper++) {
    const dir = direction(spin + topper * GOLDEN_ANGLE);
    const start = onTrunk(0.84 + topper * 0.013);
    const tip = add(start, add(mul(dir, range(0.038, 0.101)), mul(UP, range(0.040, 0.089))));
    branch([start, tip], [0.0037, 0.001], 5);
    spray(tip, dir, range(0.034, 0.064), 15);
  }

  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (const { positions } of [wood, leaves]) {
    positions.forEach((value, i) => {
      const axis = i % 3;
      low[axis] = Math.min(low[axis], value);
      high[axis] = Math.max(high[axis], value);
    });
  }
  for (const { positions } of [wood, leaves]) {
    positions.forEach((value, i) => {
      const axis = i % 3;
      positions[i] = (value - low[axis]) / (high[axis] - low[axis]) - (axis === 1 ? 0 : 0.5);
    });
  }
  return { wood, leaves };
}

