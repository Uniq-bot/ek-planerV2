import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { Box3, Matrix4, Vector3 } from "three";
import { fileURLToPath, pathToFileURL } from "node:url";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tempRoot = path.join(projectRoot, "node_modules", ".cache");
fs.mkdirSync(tempRoot, { recursive: true });
const outputRoot = fs.mkdtempSync(path.join(tempRoot, "ekplanner-3d-geometry-"));

function compileTypeScript(relativeSourcePath) {
  const sourcePath = path.join(projectRoot, relativeSourcePath);
  const outputPath = path.join(outputRoot, relativeSourcePath.replace(/\.ts$/, ".js"));
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const source = fs.readFileSync(sourcePath, "utf8");
  const result = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  });
  fs.writeFileSync(outputPath, result.outputText);
}

function worldBounds({ shape, thicknessMm, centerX, centerY, rotation, topY }) {
  const geometry = createSlabPrismGeometry(shape, thicknessMm);
  geometry.applyMatrix4(new Matrix4().makeRotationX(-Math.PI / 2));
  geometry.applyMatrix4(new Matrix4().makeRotationY(rotation));
  geometry.applyMatrix4(new Matrix4().makeTranslation(
    centerX / 1000,
    topY - Math.max(1, thicknessMm) / 1000,
    -centerY / 1000
  ));
  geometry.computeBoundingBox();
  const bounds = geometry.boundingBox.clone();
  geometry.dispose();
  return bounds;
}

compileTypeScript("lib/geometry/floorOpening.ts");
compileTypeScript("lib/geometry/insetPolygon.ts");
compileTypeScript("lib/geometry/floorFit.ts");
compileTypeScript("lib/geometry/slabShape.ts");

const floorOpening = await import(pathToFileURL(path.join(outputRoot, "lib/geometry/floorOpening.js")).href);
const slabShape = await import(pathToFileURL(path.join(outputRoot, "lib/geometry/slabShape.js")).href);
const { rectanglePolygon } = floorOpening;
const { createSlabPrismGeometry, createSlabShape } = slabShape;

try {
  const centerX = 1000;
  const centerY = -500;
  const widthMm = 3000;
  const depthMm = 2000;
  const wallThicknessMm = 150;
  const interiorWidthMm = widthMm - wallThicknessMm;
  const interiorDepthMm = depthMm - wallThicknessMm;
  const rotation = Math.PI / 6;
  const footprint = rectanglePolygon(centerX, centerY, interiorWidthMm, interiorDepthMm, rotation * 180 / Math.PI);
  const shape = createSlabShape({
    footprint,
    centerX,
    centerY,
    rotation,
    insetMm: 0,
    openings: [],
  });
  const floorBounds = worldBounds({
    shape,
    thicknessMm: 150,
    centerX,
    centerY,
    rotation,
    topY: 0,
  });
  const ceilingElevation = 2700 / 1000;
  const ceilingThicknessMm = 120;
  const ceilingBounds = worldBounds({
    shape,
    thicknessMm: ceilingThicknessMm,
    centerX,
    centerY,
    rotation,
    topY: ceilingElevation + ceilingThicknessMm / 1000,
  });

  const halfX = (Math.cos(rotation) * interiorWidthMm + Math.sin(rotation) * interiorDepthMm) / 2000;
  const halfZ = (Math.sin(rotation) * interiorWidthMm + Math.cos(rotation) * interiorDepthMm) / 2000;
  assert.ok(Math.abs(floorBounds.min.x - (centerX / 1000 - halfX)) < 1e-4, "rotated floor minX follows the room footprint");
  assert.ok(Math.abs(floorBounds.max.x - (centerX / 1000 + halfX)) < 1e-4, "rotated floor maxX follows the room footprint");
  assert.ok(Math.abs(floorBounds.min.z - (-centerY / 1000 - halfZ)) < 1e-4, "rotated floor minZ follows the room footprint");
  assert.ok(Math.abs(floorBounds.max.z - (-centerY / 1000 + halfZ)) < 1e-4, "rotated floor maxZ follows the room footprint");
  assert.ok(Math.abs(floorBounds.min.y + 0.15) < 1e-4, "floor slab bottom is 150 mm below floor level");
  assert.ok(Math.abs(floorBounds.max.y) < 1e-4, "floor slab top meets floor level");
  assert.ok(Math.abs(ceilingBounds.min.y - ceilingElevation) < 1e-4, "ceiling slab bottom meets ceiling elevation");
  assert.ok(Math.abs(ceilingBounds.max.y - (ceilingElevation + ceilingThicknessMm / 1000)) < 1e-4,
    "ceiling slab thickness extends above the ceiling elevation");

  const opening = rectanglePolygon(0, 0, 1000, 1000);
  const openingShape = createSlabShape({
    footprint: rectanglePolygon(0, 0, 4000, 3000),
    centerX: 0,
    centerY: 0,
    rotation: 0,
    insetMm: 0,
    openings: [opening],
  });
  const openingGeometry = createSlabPrismGeometry(openingShape, 150);
  const positions = openingGeometry.getAttribute("position");
  const indices = openingGeometry.index?.array ?? Array.from({ length: positions.count }, (_, index) => index);
  let horizontalTrianglesInsideOpening = 0;
  for (let triangle = 0; triangle < indices.length; triangle += 3) {
    const vertices = [0, 1, 2].map((offset) => {
      const index = Number(indices[triangle + offset]);
      return [positions.getX(index), positions.getY(index), positions.getZ(index)];
    });
    const zValues = vertices.map((vertex) => vertex[2]);
    const isHorizontalFace = Math.max(...zValues) - Math.min(...zValues) < 1e-6 &&
      (Math.abs(zValues[0]) < 1e-6 || Math.abs(zValues[0] - 0.15) < 1e-6);
    if (!isHorizontalFace) continue;
    const x = vertices.reduce((sum, vertex) => sum + vertex[0], 0) / 3;
    const y = vertices.reduce((sum, vertex) => sum + vertex[1], 0) / 3;
    if (Math.abs(x) < 0.49 && Math.abs(y) < 0.49) horizontalTrianglesInsideOpening += 1;
  }
  assert.equal(horizontalTrianglesInsideOpening, 0, "floor opening remains empty through the slab thickness");
  openingGeometry.dispose();

  const expectedBounds = new Box3(
    new Vector3(centerX / 1000 - halfX, -0.15, -centerY / 1000 - halfZ),
    new Vector3(centerX / 1000 + halfX, 0, -centerY / 1000 + halfZ)
  );
  assert.ok(floorBounds.min.distanceTo(expectedBounds.min) < 1e-4);
  assert.ok(floorBounds.max.distanceTo(expectedBounds.max) < 1e-4);
  console.log("3D room geometry validation passed: rotated wall-bounded floor extents, ceiling elevation/thickness, and slab opening.");
} finally {
  fs.rmSync(outputRoot, { recursive: true, force: true });
}
