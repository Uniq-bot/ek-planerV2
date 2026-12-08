import type { Vector3 } from "three";
import { planYToWorldZ } from "./planOrientation";
import type { SceneWall } from "./sceneModel";

export function isWallHiddenByCutaway(
  wall: SceneWall,
  cameraPosition: Vector3,
  target: { x: number; z: number }
): boolean {
  const viewX = cameraPosition.x - target.x;
  const viewZ = cameraPosition.z - target.z;
  const viewLength = Math.hypot(viewX, viewZ);
  if (viewLength < 0.01) return false;

  const unitViewX = viewX / viewLength;
  const unitViewZ = viewZ / viewLength;
  const centerX = wall.xMm / 1000;
  const centerZ = planYToWorldZ(wall.yMm);
  const onCameraSide =
    (centerX - target.x) * unitViewX + (centerZ - target.z) * unitViewZ > 0;
  const normalX = Math.sin(wall.rotationRad);
  const normalZ = -Math.cos(wall.rotationRad);
  const facesCamera = normalX * unitViewX + normalZ * unitViewZ > 0.35;

  return onCameraSide && facesCamera;
}
