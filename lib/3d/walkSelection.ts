import type { Intersection, Mesh, Object3D } from "three";

// Take the first visible surface along the crosshair ray. Nonselectable
// surfaces still occlude objects, but invisible Orbit hitboxes do not.
export function walkSelectionId(hits: readonly Pick<Intersection, "object" | "face">[]): string | null {
  for (const hit of hits) {
    const mesh = hit.object as Mesh;
    if (!mesh.isMesh) continue;
    const material = Array.isArray(mesh.material) ? mesh.material[hit.face?.materialIndex ?? 0] : mesh.material;
    if (!material?.visible || (material.transparent && material.opacity === 0)) continue;
    let node: Object3D | null = mesh;
    let id: string | null = null;
    while (node?.visible) {
      if (id === null && typeof node.userData.planObjectId === "string") id = node.userData.planObjectId;
      node = node.parent;
    }
    if (!node) return id;
  }
  return null;
}
