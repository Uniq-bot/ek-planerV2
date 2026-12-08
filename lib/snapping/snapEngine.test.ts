import { DEFAULT_PROJECT_SETTINGS } from "@/types/project";
import type { WallObject } from "@/types/objects";
import { computeSnap } from "./snapEngine";

const end = { x: 1260.1234, y: 450 };
const wall: WallObject = {
  id: "wall", name: "Wall", type: "wall", material: "concrete",
  x: end.x / 2, y: end.y, width: end.x, depth: 150, height: 2700,
  elevationMm: 0, rotation: 0, layerId: "walls", visible: true, locked: false,
};
const settings = { ...DEFAULT_PROJECT_SETTINGS, snapEnabled: true, snapEndpoint: true, snapWall: false, snapAlignment: false, snapGrid: false };
const options = {
  rawPoint: { x: end.x + 80, y: end.y + 25 },
  objects: [wall],
  effectiveScale: 0.08,
  settings,
  wallEndpointCapture: true,
};

test("wall endpoint capture gives a usable screen target without rounding the corner", () => {
  expect(computeSnap(options)).toMatchObject({
    point: end, endpointHighlight: end, kinds: ["endpoint"],
  });
  expect(computeSnap({ ...options, effectiveScale: 0.25 }).endpointHighlight).toBeUndefined();
  expect(computeSnap({ ...options, wallEndpointCapture: false }).endpointHighlight).toBeUndefined();
});

test("endpoint capture off keeps the drawing point instead of closing the corner", () => {
  const result = computeSnap({ ...options, settings: { ...settings, snapEndpoint: false } });
  expect(result.point).toEqual(options.rawPoint);
  expect(result.endpointHighlight).toBeUndefined();
});
