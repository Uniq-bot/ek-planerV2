import { FOCUS_CAMERA_DIRECTION, fitFocusDistance, focusCenter, getRoomFocusTargets } from "./viewerFocus";
import type { SceneBounds, SceneLoopFloor, SceneRoom } from "./sceneModel";

const bounds: SceneBounds = { minX: 12, maxX: 21, minY: 3, maxY: 5.7, minZ: -4, maxZ: 1 };

test.each([0.55, 1, 2])("projects every room corner inside the frame at aspect %s", (aspect) => {
  const [dx, dy, dz] = FOCUS_CAMERA_DIRECTION;
  const yaw = Math.atan2(dx, dz);
  const pitch = Math.atan2(dy, Math.hypot(dx, dz));
  const [cx, cy, cz] = focusCenter(bounds);
  const distance = fitFocusDistance(bounds, 42, aspect);
  const halfFov = Math.tan(21 * Math.PI / 180);
  for (const x of [bounds.minX, bounds.maxX]) {
    for (const y of [bounds.minY, bounds.maxY]) {
      for (const z of [bounds.minZ, bounds.maxZ]) {
        const cameraX = (x - cx) * Math.cos(yaw) - (z - cz) * Math.sin(yaw);
        const depthAfterYaw = (x - cx) * Math.sin(yaw) + (z - cz) * Math.cos(yaw);
        const cameraY = (y - cy) * Math.cos(pitch) - depthAfterYaw * Math.sin(pitch);
        const depth = distance - ((y - cy) * Math.sin(pitch) + depthAfterYaw * Math.cos(pitch));
        expect(depth).toBeGreaterThan(0);
        expect(Math.max(Math.abs(cameraX) / aspect, Math.abs(cameraY)) / (depth * halfFov)).toBeLessThanOrEqual(0.841);
      }
    }
  }
});

test("focuses a rotated upper room and leaves manual floor patches out of Rooms", () => {
  const room: SceneRoom = {
    id: "study", floorId: "upper", name: "Study", xMm: 15000, yMm: 2000,
    floorElevationMm: 3000, ceilingElevationMm: 5700, elevationMm: 0,
    widthMm: 4000, depthMm: 2000, rotationRad: Math.PI / 2, floorMaterial: "wood",
    floorSurfaceEnabled: true, manualFloor: false, fillColor: "#ffffff",
    slabThicknessMm: 150, ceilingThicknessMm: 120, slabInsetMm: 0, hasSlabAbove: false,
  };
  const loop: SceneLoopFloor = {
    id: "wall-loop", floorId: "ground", name: "Living room", centerXMm: 500,
    centerYMm: 500, floorElevationMm: 0, ceilingElevationMm: 2700,
    points: [{ x: 0, y: 0 }, { x: 1000, y: 0 }, { x: 1000, y: 1000 }],
    slabThicknessMm: 150, ceilingThicknessMm: 120, slabInsetMm: 0, hasSlabAbove: true,
  };
  const targets = getRoomFocusTargets([room, { ...room, id: "finish", manualFloor: true }], [loop]);
  expect(targets.map(({ id, floorId }) => [id, floorId])).toEqual([
    ["room:study", "upper"], ["loop:wall-loop", "ground"],
  ]);
  expect(focusCenter(targets[0].bounds)).toEqual([15, 4.35, -2]);
  expect(targets[0].bounds.maxX - targets[0].bounds.minX).toBeCloseTo(2);
  expect(targets[0].bounds.maxZ - targets[0].bounds.minZ).toBeCloseTo(4);
});
