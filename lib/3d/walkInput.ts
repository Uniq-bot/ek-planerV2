export const WALK_SPEED_MM_S = 2400;
export const SPRINT_SPEED_MM_S = 4800;
const LOOK_SENSITIVITY = 0.0027;

export const WALK_KEYS = new Set([
  "KeyW", "KeyA", "KeyS", "KeyD",
  "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "ShiftLeft", "ShiftRight",
]);

function movementAxes(keys: ReadonlySet<string>) {
  return {
    forward: Number(keys.has("KeyW") || keys.has("ArrowUp")) - Number(keys.has("KeyS") || keys.has("ArrowDown")),
    right: Number(keys.has("KeyD") || keys.has("ArrowRight")) - Number(keys.has("KeyA") || keys.has("ArrowLeft")),
  };
}

export function createWalkInput() {
  const keys = new Set<string>();
  let dx = 0, dy = 0, pick = false;
  let wake: (() => void) | undefined;
  return {
    setWake: (next?: () => void) => { wake = next; },
    press: (key: string) => { keys.add(key); wake?.(); },
    release: (key: string) => { keys.delete(key); },
    isMoving: () => {
      const { forward, right } = movementAxes(keys);
      return forward !== 0 || right !== 0;
    },
    look: (x: number, y: number) => { dx += x; dy += y; wake?.(); },
    pick: () => { pick = true; wake?.(); },
    read: () => {
      const frame = { keys, dx, dy, pick };
      dx = dy = 0;
      pick = false;
      return frame;
    },
    clear: () => { keys.clear(); dx = dy = 0; pick = false; },
  };
}

export type WalkInput = ReturnType<typeof createWalkInput>;

export function resolveWalkInputFrame(
  { keys, dx, dy }: ReturnType<WalkInput["read"]>,
  yaw: number,
  pitch: number,
  delta: number,
) {
  // Turn first, then walk in the new direction in the same frame.
  const nextYaw = yaw - dx * LOOK_SENSITIVITY;
  const nextPitch = Math.max(-1.47, Math.min(1.47, pitch - dy * LOOK_SENSITIVITY));
  const { forward, right } = movementAxes(keys);
  const moving = forward !== 0 || right !== 0;
  let xMm = 0;
  let yMm = 0;
  if (moving) {
    const speed = keys.has("ShiftLeft") || keys.has("ShiftRight") ? SPRINT_SPEED_MM_S : WALK_SPEED_MM_S;
    const stride = speed * Math.min(delta, 0.05) / Math.hypot(forward, right);
    const c = Math.cos(nextYaw), s = Math.sin(nextYaw);
    xMm = (right * c - forward * s) * stride;
    yMm = -(right * s + forward * c) * stride;
  }
  return { yaw: nextYaw, pitch: nextPitch, moving, xMm, yMm };
}
