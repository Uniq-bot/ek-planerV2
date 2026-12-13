jest.mock("three", () => {
  class MockBufferGeometry {
    attributes: Record<string, { array: number[] }> = {};
    setAttribute(name: string, attribute: { array: number[] }) { this.attributes[name] = attribute; }
    computeVertexNormals() {}
    computeBoundingBox() {}
    computeBoundingSphere() {}
  }
  class MockFloat32BufferAttribute { constructor(public array: number[]) {} }
  return { BufferGeometry: MockBufferGeometry, Float32BufferAttribute: MockFloat32BufferAttribute };
});

import type { OpeningObject, WallObject } from "@/types/objects";
import type { ProjectFloor } from "@/types/project";
import { getWallPoseAtOffset } from "@/lib/geometry/wall";
import { getWallArcLength, wallArcOffsetFromLength, wallArcLengthFromOffset } from "@/lib/geometry/wallArc";
import { deriveSceneModel } from "./sceneModel";
import { createWallGeometry } from "./wallMesh";
import { canWalkAt, moveWalkPosition, walkWallBarriers, type WalkLevel } from "./walkthrough";

const floor: ProjectFloor = {
  id: "ground", name: "Ground Floor", elevationMm: 0, floorToFloorHeightMm: 3000,
  defaultCeilingHeightMm: 2700, slabThicknessMm: 150, ceilingThicknessMm: 120, slabInsetMm: 20,
};
const wall: WallObject = {
  id: "curve", name: "Bowed wall", type: "wall", material: "concrete", floorId: floor.id,
  layerId: "walls", locked: false, visible: true, width: 4000, depth: 150, height: 2700,
  x: 200, y: 100, rotation: 23, elevationMm: 0, arcSagittaMm: 1500,
};
const opening = (type: OpeningObject["type"], offset: number): OpeningObject => ({
  id: type, name: type, type, layerId: "openings", floorId: floor.id,
  locked: false, visible: true, x: -10000, y: 20000, rotation: 0,
  width: 980, depth: 150, height: type === "window" ? 1200 : 2100, elevationMm: 0,
  sillHeight: type === "window" ? 900 : 0, doorSwing: "left-in",
  offsetFromWallCenter: offset, hostWallId: wall.id,
});

function derive(host: WallObject, openings: OpeningObject[]) {
  return deriveSceneModel({ objects: [host, ...openings], layers: [], floors: [floor], activeFloorId: floor.id });
}

test("uses actual distance along the arc and anchors a flat frame to both jambs", () => {
  const offset = 1250;
  const scene = derive(wall, [opening("door", offset)]);
  expect(scene.diagnostics).toEqual([]);
  const [sceneWall] = scene.walls;
  const [door] = sceneWall.openings;
  expect(door.widthMm).toBeCloseTo(980);
  expect(door.offsetFromWallCenterMm).toBeCloseTo(offset);
  const arc = door.arc!;
  expect(wallArcLengthFromOffset(wall, arc.endMm) - wallArcLengthFromOffset(wall, arc.startMm)).toBeCloseTo(980);
  expect(arc.frameWidthMm).toBeLessThan(door.widthMm);
  const center = getWallPoseAtOffset(wall, offset);
  const jambs = [getWallPoseAtOffset(wall, arc.startMm), getWallPoseAtOffset(wall, arc.endMm)];
  const yaw = (wall.rotation * Math.PI / 180) + arc.yawRad;
  const frameCenter = { x: center.x + arc.frameInsetMm * Math.sin(yaw), y: center.y - arc.frameInsetMm * Math.cos(yaw) };
  for (const [index, sign] of [-1, 1].entries()) {
    expect(frameCenter.x + sign * arc.frameWidthMm / 2 * Math.cos(yaw)).toBeCloseTo(jambs[index].x, 3);
    expect(frameCenter.y + sign * arc.frameWidthMm / 2 * Math.sin(yaw)).toBeCloseTo(jambs[index].y, 3);
  }
});

test("raycasts through an off-center curved doorway, but not above it or through the neighboring wall", () => {
  const offset = 1000;
  const [sceneWall] = derive(wall, [opening("door", offset)]).walls;
  const geometry = createWallGeometry(sceneWall, { capConnectedEnds: true });
  const vertices = geometry.attributes.position.array;
  const angle = sceneWall.rotationRad;
  const rayHitsWall = (offsetMm: number, height: number) => {
    const pose = getWallPoseAtOffset(wall, offsetMm);
    const x = pose.x - wall.x, y = pose.y - wall.y;
    const u = (x * Math.cos(angle) + y * Math.sin(angle)) / 1000;
    const v = (x * Math.sin(angle) - y * Math.cos(angle)) / 1000;
    const yaw = pose.rotation * Math.PI / 180 - angle;
    const nx = Math.sin(yaw), nz = Math.cos(yaw);
    // Slice each triangle at the ray height and test its line segment against the normal ray.
    for (let triangle = 0; triangle < vertices.length; triangle += 9) {
      const hits: Array<{ x: number; z: number }> = [];
      for (let j = 0; j < 3; j++) {
        const a = triangle + j * 3, b = triangle + ((j + 1) % 3) * 3;
        if ((vertices[a + 1] > height) === (vertices[b + 1] > height)) continue;
        const t = (height - vertices[a + 1]) / (vertices[b + 1] - vertices[a + 1]);
        hits.push({ x: vertices[a] + (vertices[b] - vertices[a]) * t - u,
          z: vertices[a + 2] + (vertices[b + 2] - vertices[a + 2]) * t - v });
      }
      if (hits.length < 2) continue;
      const [a, b] = hits;
      const sa = a.x * nz - a.z * nx, sb = b.x * nz - b.z * nx;
      if (sa * sb <= 0 && sa !== sb) {
        const t = sa / (sa - sb);
        const reach = (a.x + (b.x - a.x) * t) * nx + (a.z + (b.z - a.z) * t) * nz;
        if (Math.abs(reach) < 0.16) return true;
      }
    }
    return false;
  };
  expect(rayHitsWall(offset, 1.1)).toBe(false);
  expect(rayHitsWall(offset, 2.3)).toBe(true);
  expect(rayHitsWall(wallArcOffsetFromLength(wall, wallArcLengthFromOffset(wall, offset) + 500), 1.1)).toBe(true);
});

test("walkthrough admits the curved door but still blocks at a curved window", () => {
  const host = { ...wall, rotation: 0, x: 0, y: 0 };
  const end = getWallArcLength(host) / 2;
  const offCenter = wallArcOffsetFromLength(host, end - 650);
  const [sceneWall] = derive(host, [opening("door", 0), opening("window", offCenter)]).walls;
  const level: WalkLevel = {
    elevationMm: 0, barriers: walkWallBarriers([sceneWall], 0), surfaces: [], holes: [],
    requiresSurface: false, limits: { minX: -2500, maxX: 2500, minY: -100, maxY: 2500 },
    spawn: { x: 0, y: 1000 },
  };
  expect(moveWalkPosition(level, level.spawn, 0, 1000).y).toBeCloseTo(2000);
  const windowPose = getWallPoseAtOffset(host, offCenter);
  expect(canWalkAt(level, windowPose)).toBe(false);
  expect(canWalkAt(level, getWallPoseAtOffset(host, -900))).toBe(false);
});
