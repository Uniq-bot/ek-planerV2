import { Vector3, type Camera } from "three";

// In the Y-up scene: east is +X, north is -Z, and south is +Z.
export const SCENE_NORTH = new Vector3(0, 0, -1);

const forward = new Vector3();
const screenRight = new Vector3();
const screenUp = new Vector3();

export function getCompassRotation(camera: Camera): number {
  camera.getWorldDirection(forward);
  if (Math.hypot(forward.x, forward.z) > 1e-6) {
    // A compass follows the horizontal heading, even at or below the horizon.
    return -Math.atan2(forward.x, -forward.z) * 180 / Math.PI;
  }

  // Directly overhead there is no horizontal heading. Use the camera's
  // screen axes so the compass still follows rotations of the top view.
  screenRight.set(1, 0, 0).applyQuaternion(camera.quaternion);
  screenUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
  return Math.atan2(SCENE_NORTH.dot(screenRight), SCENE_NORTH.dot(screenUp)) * 180 / Math.PI;
}
