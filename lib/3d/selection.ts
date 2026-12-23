import { Box3, BoxGeometry, Matrix4, Mesh, MeshBasicMaterial, Vector3, type Object3D } from "three";

// Three.js raycasts hidden meshes by default. Returning false also skips the
// children of a hidden opening group, including its model and selection box.
export function raycastCutaway(this: Object3D, ...args: Parameters<Mesh["raycast"]>) {
  if (!this.visible) return false;
  if (this instanceof Mesh) Mesh.prototype.raycast.apply(this, args);
}

export function selectionId(object: Object3D): string | null {
  let current: Object3D | null = object;
  while (current) {
    if (typeof current.userData.planObjectId === "string") return current.userData.planObjectId;
    current = current.parent;
  }
  return null;
}

// A hit on a helper (including the transform plane) can precede a real
// object. Let the event reach that object so its own handlers still run.
export function resolveSceneClick(object: Object3D, intersections: readonly { object: Object3D }[]) {
  const id = selectionId(object);
  if (id !== null) return id;
  return intersections.some(hit => selectionId(hit.object) !== null) ? undefined : null;
}

// Fill gaps between parts of a model (chair legs, window frames, railings),
// so clicking the object's body does not require hitting a tiny mesh.
export function addSelectionTargets(root: Object3D, solidIds: Set<string>): () => void {
  root.updateWorldMatrix(true, true);
  const targets: Mesh[] = [];
  const objects: Object3D[] = [];
  root.traverse((object) => {
    if (solidIds.has(object.userData.planObjectId)) objects.push(object);
  });
  for (const object of objects) {
    const bounds = new Box3();
    const inverse = object.matrixWorld.clone().invert();
    object.traverse((child) => {
      if (!(child instanceof Mesh) || !child.visible) return;
      if (!child.geometry.boundingBox) child.geometry.computeBoundingBox();
      if (child.geometry.boundingBox) bounds.union(child.geometry.boundingBox.clone().applyMatrix4(
        new Matrix4().multiplyMatrices(inverse, child.matrixWorld)
      ));
    });
    if (bounds.isEmpty()) continue;
    const size = bounds.getSize(new Vector3()).max(new Vector3(0.04, 0.04, 0.04));
    const target = new Mesh(new BoxGeometry(size.x, size.y, size.z), new MeshBasicMaterial({ visible: false }));
    target.position.copy(bounds.getCenter(new Vector3()));
    object.add(target);
    targets.push(target);
  }
  return () => targets.forEach((target) => {
    target.removeFromParent();
    target.geometry.dispose();
    (target.material as MeshBasicMaterial).dispose();
  });
}
