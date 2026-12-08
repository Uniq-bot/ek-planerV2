import { isWallHiddenByCutaway } from "./wallVisibility";
import type { SceneWall } from "./sceneModel";

const target = { x: 0, z: 0 };
const camera = { x: 3, y: 3, z: -3 } as import("three").Vector3;

function wall(xMm: number, yMm: number, rotationRad: number): SceneWall {
  return { xMm, yMm, rotationRad } as SceneWall;
}

describe("camera-facing cutaway walls", () => {
  test("hides only walls on the camera side whose face points toward the camera", () => {
    expect(isWallHiddenByCutaway(wall(0, -1000, 0), camera, target)).toBe(true);
    expect(isWallHiddenByCutaway(wall(1500, 0, Math.PI / 2), camera, target)).toBe(true);
    expect(isWallHiddenByCutaway(wall(0, 1000, 0), camera, target)).toBe(false);
    expect(isWallHiddenByCutaway(wall(-1500, 0, Math.PI / 2), camera, target)).toBe(false);
  });

  test("keeps the cutaway decision stable when the camera is directly above the target", () => {
    expect(isWallHiddenByCutaway(wall(0, -1000, 0), { x: 0, y: 5, z: 0 } as import("three").Vector3, target)).toBe(false);
  });
});
