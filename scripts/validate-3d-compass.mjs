import { Object3D, PerspectiveCamera, Vector3 } from "three";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cacheRoot = path.join(projectRoot, "node_modules", ".cache");
fs.mkdirSync(cacheRoot, { recursive: true });
const tempRoot = fs.mkdtempSync(path.join(cacheRoot, "ekplanner-compass-"));
const compiledPath = path.join(tempRoot, "compass.mjs");
fs.writeFileSync(compiledPath, ts.transpileModule(
  fs.readFileSync(path.join(projectRoot, "lib/3d/compass.ts"), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }
).outputText);
const { getCompassRotation, SCENE_NORTH } = await import(pathToFileURL(compiledPath).href);

const orientationPath = path.join(tempRoot, "planOrientation.mjs");
fs.writeFileSync(orientationPath, ts.transpileModule(
  fs.readFileSync(path.join(projectRoot, "lib/3d/planOrientation.ts"), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }
).outputText);
const { PLAN_MESH_SCALE, planYToWorldZ, modelToWorldBounds } = await import(pathToFileURL(orientationPath).href);

function expectAngle(actual, expected) {
  const difference = (actual - expected) * Math.PI / 180;
  assert.ok(Math.abs(Math.atan2(Math.sin(difference), Math.cos(difference))) < 1e-6,
    `Expected ${expected}°, received ${actual}°`);
}

try {
  for (const [x, z, angle] of [[0, -1, 0], [1, 0, -90], [0, 1, 180], [-1, 0, 90]]) {
    for (const height of [5, 0.01, 0, -0.01, -1]) {
      const camera = new PerspectiveCamera();
      camera.position.set(-x * 10, height, -z * 10);
      camera.lookAt(0, 0, 0);
      expectAngle(getCompassRotation(camera), angle);
    }
  }

  const northCamera = new PerspectiveCamera();
  northCamera.position.set(0, 2.4, 10);
  northCamera.lookAt(0, 0, 0);
  const right = new Vector3(1, 0, 0).applyQuaternion(northCamera.quaternion);
  assert.ok(right.dot(new Vector3(1, 0, 0)) > 0.999999, "East must be right when facing north");
  expectAngle(getCompassRotation(northCamera), 0);

  for (const [up, angle] of [
    [SCENE_NORTH, 0],
    [new Vector3(1, 0, 0), -90],
    [new Vector3(0, 0, 1), 180],
    [new Vector3(-1, 0, 0), 90],
  ]) {
    const camera = new PerspectiveCamera();
    camera.position.set(0, 10, 0);
    camera.up.copy(up);
    camera.lookAt(0, 0, 0);
    expectAngle(getCompassRotation(camera), angle);
  }
  // Use real camera projection with an asymmetric 2D footprint. The old
  // negative-Z builder positions used directly would invert north and south.
  const top = new PerspectiveCamera();
  top.position.set(4, 10, 3);
  top.up.copy(SCENE_NORTH);
  top.lookAt(4, 0, 3);
  top.updateMatrixWorld();
  const projectPlan = (x, y) => new Vector3(x, 0, -y).multiply(new Vector3(...PLAN_MESH_SCALE)).project(top);
  const north = projectPlan(4, 1), south = projectPlan(4, 7);
  const east = projectPlan(7, 3), west = projectPlan(2, 3);
  assert.ok(north.y > south.y, "The north edge of the 2D plan must appear above the south edge in 3D Top view");
  assert.ok(east.x > west.x, "East must still be right in 3D Top view");
  assert.equal(planYToWorldZ(-2000), -2, "Walkthrough and labels use the same north");
  assert.deepEqual(modelToWorldBounds({ minX: 1, maxX: 7, minY: 0, maxY: 3, minZ: -7, maxZ: -1 }),
    { minX: 1, maxX: 7, minY: 0, maxY: 3, minZ: 1, maxZ: 7 });
  const meshRoot = new Object3D();
  meshRoot.scale.set(...PLAN_MESH_SCALE);
  const doorHost = new Object3D();
  doorHost.position.set(0, 0, -4);
  doorHost.rotation.y = Math.PI / 3;
  meshRoot.add(doorHost);
  const door = new Object3D();
  door.position.x = 1;
  doorHost.add(door);
  const marker = door.getWorldPosition(new Vector3());
  const alongWall = new Vector3(1, 0, 0).applyAxisAngle(new Vector3(0, 1, 0), -doorHost.rotation.y);
  const draggedDoor = doorHost.worldToLocal(marker.add(alongWall));
  assert.ok(Math.abs(draggedDoor.x - 2) < 1e-8 && Math.abs(draggedDoor.z) < 1e-8,
    "A 3D door drag must remain on the same plan wall after reorientation");
  console.log("Compass validation passed: cardinal headings, horizon tilts, east/right, and overhead rotations.");
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true });
}
