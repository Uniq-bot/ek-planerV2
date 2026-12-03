import { PerspectiveCamera, Vector3 } from "three";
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
  console.log("Compass validation passed: cardinal headings, horizon tilts, east/right, and overhead rotations.");
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true });
}
