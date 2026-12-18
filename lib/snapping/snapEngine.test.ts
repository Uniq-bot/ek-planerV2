import { DEFAULT_PROJECT_SETTINGS } from "@/types/project";
import type { WallObject } from "@/types/objects";
import { computeSnap } from "./snapEngine";
import { getWallPoseAtOffset, wallGeometryFromEndpoints } from "@/lib/geometry/wall";
import { getWallArcLength, wallArcLengthFromOffset } from "@/lib/geometry/wallArc";
import { computeWallTopology } from "@/lib/geometry/wallJoins";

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

test("a near miss at a corner prefers the exact end over a projection onto the wall", () => {
  const rawPoint = { x: end.x - 150, y: end.y + 70 };
  const snap = computeSnap({ ...options, rawPoint, settings: DEFAULT_PROJECT_SETTINGS });
  expect(snap).toMatchObject({ point: end, endpointHighlight: end, kinds: ["endpoint"] });
});

test("a branch near a straight face creates an exact T junction without splitting the host", () => {
  const rawPoint = { x: 550, y: end.y + 155 };
  const input = { ...options, rawPoint, settings: { ...settings, snapWall: true } };
  const snap = computeSnap(input);
  expect(snap).toMatchObject({ point: { x: 550, y: end.y }, kinds: ["wall"], endpointHighlight: snap.point });
  const branch = { ...wall, id: "branch", ...wallGeometryFromEndpoints(snap.point, { x: 550, y: 3450 }) };
  const topology = computeWallTopology([wall, branch]);
  expect(topology.renderByWallId.get(branch.id)?.subSegments[0].startJunction).toBe(true);
  expect(topology.renderByWallId.get(wall.id)?.subSegments).toHaveLength(2);
  expect(computeSnap({ ...input, effectiveScale: 0.5 }).point).toEqual(rawPoint);
  expect(computeSnap({ ...input, settings }).point).toEqual(rawPoint);
  expect(computeSnap({ ...input, acceptsWallTarget: () => false }).point).toEqual(rawPoint);
  expect(computeSnap({ ...input, objects: [{ ...wall, visible: false }] }).point).toEqual(rawPoint);
  expect(computeSnap({ ...input, excludeIds: new Set([wall.id]) }).point).toEqual(rawPoint);
  expect(computeSnap({ ...input, wallEndpointCapture: false }).point).toEqual(rawPoint);
});

test("carries the tangent and size-aware chord offset through the opening preview snap", () => {
  const curved = { ...wall, width: 2400, arcSagittaMm: 700 };
  const endpoint = getWallPoseAtOffset(curved, curved.width / 2);
  const width = 1400;
  const hostOptions = {
    ...options, rawPoint: endpoint, objects: [curved], settings: { ...settings, snapWall: true },
    wallEndpointCapture: false, preferWallHosting: true, openingWidthMm: width,
  };
  const result = computeSnap(hostOptions);
  expect(result.hostWall?.wall).toBe(curved);
  const offset = result.hostWall!.offsetFromWallCenter;
  const pose = getWallPoseAtOffset(curved, offset);
  expect(result.point).toEqual({ x: pose.x, y: pose.y });
  expect(result.hostWall!.rotation).toBe(pose.rotation);
  expect(result.hostWall!.rotation).not.toBe(curved.rotation);
  expect(wallArcLengthFromOffset(curved, offset) + width / 2).toBeCloseTo(getWallArcLength(curved) / 2);
  expect(computeSnap({ ...hostOptions, openingWidthMm: 5000 })).toMatchObject({
    snapped: false, openingTooWide: true, point: endpoint,
  });
});

test("bent wall endpoint drag grabs real ends, not other objects or excluded walls", () => {
  const curved = { ...wall, arcSagittaMm: 300 };
  const otherWall = { ...curved, id: "dragged" };
  const result = computeSnap({ ...options, objects: [otherWall, curved], excludeIds: new Set(["dragged"]) });
  expect(result).toMatchObject({ point: end, kinds: ["endpoint"] });
  expect(computeSnap({ ...options, objects: [curved], acceptsWallTarget: () => false }).snapped).toBe(false);
});

test("curved sides magnetize to the render junction, independently from endpoint magnets", () => {
  const curved = { ...wall, x: 0, y: 0, width: 2400, arcSagittaMm: 700 };
  const curvedOptions = {
    ...options, rawPoint: { x: 0, y: 810 }, objects: [curved],
    settings: { ...settings, snapWall: true, snapEndpoint: false },
  };
  expect(computeSnap(curvedOptions)).toMatchObject({
    point: { x: 0, y: 700 }, endpointHighlight: { x: 0, y: 700 }, kinds: ["wall"],
  });
  const nearEnd = { x: 1220, y: 0 };
  expect(computeSnap({ ...curvedOptions, rawPoint: nearEnd }).point).toEqual(nearEnd);
  expect(computeSnap({ ...curvedOptions, wallEndpointCapture: false }).snapped).toBe(false);
  expect(computeSnap({ ...curvedOptions, settings: { ...curvedOptions.settings, snapEnabled: false } }).snapped).toBe(false);
});
