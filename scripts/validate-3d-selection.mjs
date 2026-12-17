import { Group, Mesh, BoxGeometry, MeshBasicMaterial, Raycaster, Vector3 } from "three";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import ts from "typescript";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cacheRoot = path.join(projectRoot, "node_modules", ".cache");
fs.mkdirSync(cacheRoot, { recursive: true });
const tempRoot = fs.mkdtempSync(path.join(cacheRoot, "ekplanner-selection-"));
const compiledPath = path.join(tempRoot, "selection.mjs");
fs.writeFileSync(compiledPath, ts.transpileModule(
  fs.readFileSync(path.join(projectRoot, "lib/3d/selection.ts"), "utf8"),
  { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }
).outputText);
const { addSelectionTargets, raycastCutaway, selectionId } = await import(pathToFileURL(compiledPath).href);

try {
  const scene = new Group();
  const furniture = new Group();
  furniture.userData.planObjectId = "chair";
  furniture.position.set(3, 1, -2);
  furniture.rotation.y = Math.PI / 4;
  scene.add(furniture);
  for (const x of [-0.8, 0.8]) {
    const leg = new Mesh(new BoxGeometry(0.1, 2, 1), new MeshBasicMaterial());
    leg.position.x = x;
    furniture.add(leg);
  }
  scene.updateMatrixWorld(true);
  const ray = new Raycaster(new Vector3(3, 1, 4), new Vector3(0, 0, -1));
  assert.equal(ray.intersectObject(scene, true).length, 0, "The ray should pass between the chair parts");
  const cleanup = addSelectionTargets(scene, new Set(["chair"]));
  scene.updateMatrixWorld(true);
  const hits = ray.intersectObject(scene, true);
  assert.ok(hits.length > 0, "Clicking between model parts should select the whole object");
  assert.equal(selectionId(hits[0].object), "chair");
  assert.equal(selectionId(furniture.children[0]), "chair");
  assert.equal(selectionId(scene), null, "Decorative scene objects should not intercept selection");
  furniture.raycast = raycastCutaway;
  furniture.visible = false;
  assert.equal(ray.intersectObject(scene, true).length, 0, "Cutaway openings must not block objects behind them");
  furniture.visible = true;
  assert.ok(ray.intersectObject(scene, true).length > 0);
  const wall = new Mesh(new BoxGeometry(), new MeshBasicMaterial());
  wall.raycast = raycastCutaway;
  wall.position.copy(furniture.position);
  wall.updateMatrixWorld(true);
  assert.ok(ray.intersectObject(wall).length > 0);
  wall.visible = false;
  assert.equal(ray.intersectObject(wall).length, 0, "Hidden walls must not intercept clicks");
  cleanup();
  assert.equal(furniture.children.length, 2, "Selection targets should be removed on cleanup");
  assert.equal(ray.intersectObject(scene, true).length, 0);
  console.log("Selection validation passed: model body hits, nested mesh ownership, rotated objects, and cleanup.");
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true });
}
