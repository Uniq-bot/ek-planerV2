import type { SceneBounds } from "./sceneModel";

// 2D canvas: east is right (+X), north is up (-Y).
// Legacy mesh builders use Z = -planY. Reflect their common parent at render
// time so a normal, right-handed overhead camera matches the 2D plan.
export const PLAN_MESH_SCALE: [number, number, number] = [1, 1, -1];

/** Coordinates for meshes inside the reflected PLAN_MESH_SCALE group. */
export function planToModelPosition(xMm: number, elevationMm: number, yMm: number): [number, number, number] {
  return [xMm / 1000, elevationMm / 1000, -yMm / 1000];
}

export function planYToWorldZ(yMm: number): number {
  return yMm / 1000;
}

export function modelZToWorldZ(z: number): number {
  return -z;
}

export function modelToWorldVector([x, y, z]: [number, number, number]): [number, number, number] {
  return [x, y, modelZToWorldZ(z)];
}

export function modelToWorldBounds(bounds: SceneBounds): SceneBounds {
  return { ...bounds, minZ: modelZToWorldZ(bounds.maxZ), maxZ: modelZToWorldZ(bounds.minZ) };
}
