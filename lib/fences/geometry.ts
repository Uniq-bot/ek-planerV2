import type { FenceObject, Point2D } from "@/types/objects";
import { distanceBetween, rotatePoint } from "@/lib/geometry/math";
import { isGateStyle } from "./catalog";

export function validFencePath(points: Point2D[], closed: boolean): boolean {
  if (points.length < (closed ? 3 : 2) || points.length > 128) return false;
  if (points.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y))) return false;
  return points.every((point, i) => {
    if (!closed && i === points.length - 1) return true;
    const length = distanceBetween(point, points[(i + 1) % points.length]);
    return length >= 100 && length <= 200000;
  });
}

export function fencePathFrame(points: Point2D[]) {
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const x = (Math.min(...xs) + Math.max(...xs)) / 2, y = (Math.min(...ys) + Math.max(...ys)) / 2;
  const width = Math.max(100, Math.max(...xs) - Math.min(...xs));
  const depth = Math.max(100, Math.max(...ys) - Math.min(...ys));
  return { x, y, width, depth, rotation: 0, flippedX: false, flippedY: false,
    path: points.map((p) => ({ x: (p.x - x) / width, y: (p.y - y) / depth })) };
}

export function fenceLocalPath(object: FenceObject): Point2D[] {
  return object.path.map((p) => ({ x: p.x * object.width * (object.flippedX ? -1 : 1), y: p.y * object.depth * (object.flippedY ? -1 : 1) }));
}
export function fenceWorldPath(object: FenceObject): Point2D[] {
  return fenceLocalPath(object).map((p) => rotatePoint({ x: p.x + object.x, y: p.y + object.y }, object.rotation, object));
}
export function fenceSegments(object: FenceObject) {
  const points = fenceLocalPath(object);
  return points.slice(0, object.closed ? points.length : -1).map((a, i) => {
    const b = points[(i + 1) % points.length];
    return { a, b, length: distanceBetween(a, b), angle: Math.atan2(b.y - a.y, b.x - a.x) };
  });
}
export function fenceLengthMm(object: FenceObject) {
  return fenceSegments(object).reduce((sum, edge) => sum + edge.length, 0);
}
export function fencePosts(object: FenceObject): Point2D[] {
  const posts = new Map<string, Point2D>();
  for (const { a, b, length } of fenceSegments(object)) {
    const divisions = isGateStyle(object.fenceStyle) ? 1 : Math.min(400, Math.max(1, Math.ceil(length / object.postSpacingMm)));
    for (let i = 0; i <= divisions; i++) {
      const p = { x: a.x + (b.x - a.x) * i / divisions, y: a.y + (b.y - a.y) * i / divisions };
      posts.set(`${p.x.toFixed(3)}:${p.y.toFixed(3)}`, p);
    }
  }
  return [...posts.values()];
}

/** Box instances in metres, shared by the 3D renderer; Y is up and plan Y maps to -Z. */
export interface FencePart {
  position: [number, number, number];
  size: [number, number, number];
  yaw: number;
  roll?: number;
  color?: string;
  glass?: boolean;
}
export function buildFenceParts(object: FenceObject): FencePart[] {
  const parts: FencePart[] = [];
  const h = object.height / 1000, t = object.thicknessMm / 1000;
  const style = object.fenceStyle;
  for (const p of fencePosts(object)) parts.push({ position: [p.x / 1000, h / 2, -p.y / 1000], size: [t, h + 0.04, t], yaw: 0 });
  for (const edge of fenceSegments(object)) {
    const length = edge.length / 1000;
    const divisions = isGateStyle(style) ? (style === "driveway-gate" ? 2 : 1) : Math.min(400, Math.max(1, Math.ceil(edge.length / object.postSpacingMm)));
    for (let panel = 0; panel < divisions; panel++) {
      const span = length / divisions;
      const gate = isGateStyle(style);
      const reverse = style === "driveway-gate" && panel === 1;
      const hinge = reverse ? length : panel * span;
      const open = (object.gateOpenAngle * Math.PI / 180) * (reverse ? -1 : 1);
      const yaw = edge.angle + (gate ? open : 0);
      const origin = { x: edge.a.x / 1000 + Math.cos(edge.angle) * hinge, z: -edge.a.y / 1000 - Math.sin(edge.angle) * hinge };
      const add = (x: number, y: number, sx: number, sy: number, sz = t * 0.45, roll = 0, glass = false, color?: string) => {
        const localX = reverse ? -x : x;
        parts.push({ position: [origin.x + Math.cos(yaw) * localX, y, origin.z - Math.sin(yaw) * localX],
          size: [Math.max(0.004, sx), Math.max(0.004, sy), sz], yaw, roll: reverse ? -roll : roll, glass, color });
      };
      const clear = Math.max(0.02, span - t), center = span / 2;
      const rails = style === "ranch" ? [0.25, 0.55, 0.85] : [0.22, 0.78];
      if (!["gabion", "horizontal-slats", "wpc", "glass-railing"].includes(style)) {
        for (const r of rails) add(center, h * r, clear, style === "wire-mesh" || style === "chain-link" ? 0.025 : 0.065);
      }
      if (style === "ranch") continue;
      if (style === "glass-railing") {
        add(center, h * 0.49, clear, h * 0.88, 0.018, 0, true);
        add(center, h, clear, 0.045, 0.055);
      } else if (style === "gabion") {
        add(center, h / 2, clear, h, t, 0, false, object.color);
        // An irregular stone face and retaining grid, without external texture dependencies.
        for (let x = 0.08; x < clear; x += 0.18) for (let y = 0.08; y < h; y += 0.15) {
          add(x + t / 2, y, 0.14, 0.11, t + 0.015, 0, false, (Math.round(x * 100 + y * 100) % 3) ? "#89887E" : "#62655D");
        }
      } else if (style === "horizontal-slats" || style === "wpc") {
        const count = Math.max(2, Math.ceil(h / 0.14));
        for (let i = 0; i < count; i++) add(center, (i + 0.5) * h / count, clear, h / count * (style === "wpc" ? 0.98 : 0.78));
      } else if (style === "chain-link") {
        // Clip both diagonal families to the panel rectangle to form diamond mesh.
        const low = 0.06, high = h - 0.04;
        for (const slope of [-1, 1]) for (let offset = -span; offset <= h + span; offset += 0.18) {
          const xa = Math.max(t / 2, slope > 0 ? low - offset : offset - high);
          const xb = Math.min(span - t / 2, slope > 0 ? high - offset : offset - low);
          if (xb <= xa) continue;
          const ya = slope * xa + offset, yb = slope * xb + offset;
          add((xa + xb) / 2, (ya + yb) / 2, Math.hypot(xb - xa, yb - ya), 0.009, 0.009, Math.atan2(yb - ya, xb - xa));
        }
      } else {
        const mesh = style === "wire-mesh";
        const privacy = style === "wood-privacy";
        const count = Math.max(2, Math.ceil(clear / (mesh ? 0.18 : privacy ? 0.12 : 0.15)));
        for (let i = 0; i < count; i++) {
          const width = mesh ? 0.009 : style === "security" || style === "driveway-gate" ? 0.025 : clear / count * (privacy ? 0.96 : 0.58);
          add(t / 2 + (i + 0.5) * clear / count, h * 0.5, width, h * 0.92, mesh ? 0.009 : t * 0.4);
          if (style === "picket" || style === "pedestrian-gate") add(t / 2 + (i + 0.5) * clear / count, h * 0.96, width * 0.7, width * 0.7, t * 0.4, Math.PI / 4);
        }
        if (mesh) for (let y = 0.08; y < h; y += 0.18) add(center, y, clear, 0.009, 0.009);
      }
      if (gate) {
        add(t / 2, h / 2, t * 0.5, h * 0.94);
        add(span - t / 2, h / 2, t * 0.5, h * 0.94);
        add(span - t * 1.5, h * 0.55, 0.12, 0.035, t * 0.85, 0, false, "#333D3A");
      }
    }
  }
  return parts;
}
