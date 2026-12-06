import type { SceneBounds, SceneLoopFloor, SceneRoom } from "./sceneModel";

export const FOCUS_CAMERA_DIRECTION = [0.78, 0.72, 1] as const;

function getRoomBounds(
  room: Pick<
    SceneRoom,
    "xMm" | "yMm" | "floorElevationMm" | "ceilingElevationMm" | "elevationMm" | "widthMm" | "depthMm" | "rotationRad"
  > & Partial<Pick<SceneRoom, "footprint">>
): SceneBounds {
  if (room.footprint?.length) {
    const xs = room.footprint.map((point) => point.x / 1000);
    const zs = room.footprint.map((point) => -point.y / 1000);
    return {
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minY: Math.min((room.floorElevationMm + room.elevationMm) / 1000, room.ceilingElevationMm / 1000),
      maxY: Math.max((room.floorElevationMm + room.elevationMm) / 1000, room.ceilingElevationMm / 1000),
      minZ: Math.min(...zs),
      maxZ: Math.max(...zs),
    };
  }

  const cos = Math.abs(Math.cos(room.rotationRad));
  const sin = Math.abs(Math.sin(room.rotationRad));
  const halfWidth = (cos * room.widthMm + sin * room.depthMm) / 2000;
  const halfDepth = (sin * room.widthMm + cos * room.depthMm) / 2000;
  const floorY = (room.floorElevationMm + room.elevationMm) / 1000;
  const ceilingY = room.ceilingElevationMm / 1000;
  const centerX = room.xMm / 1000;
  const centerZ = -room.yMm / 1000;

  return {
    minX: centerX - halfWidth,
    maxX: centerX + halfWidth,
    minY: Math.min(floorY, ceilingY),
    maxY: Math.max(floorY, ceilingY),
    minZ: centerZ - halfDepth,
    maxZ: centerZ + halfDepth,
  };
}

function getLoopBounds(loop: SceneLoopFloor): SceneBounds {
  const xs = loop.points.map((point) => point.x / 1000);
  const zs = loop.points.map((point) => -point.y / 1000);
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: loop.floorElevationMm / 1000,
    maxY: loop.ceilingElevationMm / 1000,
    minZ: Math.min(...zs),
    maxZ: Math.max(...zs),
  };
}

export function focusCenter(bounds: SceneBounds): [number, number, number] {
  return [
    (bounds.minX + bounds.maxX) / 2,
    (bounds.minY + bounds.maxY) / 2,
    (bounds.minZ + bounds.maxZ) / 2,
  ];
}

export function getRoomFocusTargets(rooms: SceneRoom[], loops: SceneLoopFloor[]) {
  return [
    ...rooms.filter((room) => !room.manualFloor).map((room, index) => ({
      id: `room:${room.id}`, floorId: room.floorId, label: room.name || `Room ${index + 1}`, bounds: getRoomBounds(room),
    })),
    ...loops.map((loop) => ({
      id: `loop:${loop.id}`, floorId: loop.floorId, label: loop.name, bounds: getLoopBounds(loop),
    })),
  ];
}

export type RoomFocusTarget = ReturnType<typeof getRoomFocusTargets>[number];

/** Fit every corner in both camera axes, including a margin on narrow viewports. */
export function fitFocusDistance(bounds: SceneBounds, fovDegrees: number, aspect: number, zoom = 1): number {
  const [dx, dy, dz] = FOCUS_CAMERA_DIRECTION;
  const length = Math.hypot(dx, dy, dz);
  const horizontal = Math.hypot(dx, dz);
  const [bx, by, bz] = [dx / length, dy / length, dz / length];
  const [rx, rz] = [dz / horizontal, -dx / horizontal];
  const [ux, uy, uz] = [by * rz, bz * rx - bx * rz, -by * rx];
  const [cx, cy, cz] = focusCenter(bounds);
  const tanVertical = Math.tan(fovDegrees * Math.PI / 360) / zoom * 0.84;
  const tanHorizontal = tanVertical * Math.max(0.1, aspect);
  let distance = 1.5;
  for (const x of [bounds.minX, bounds.maxX]) {
    for (const y of [bounds.minY, bounds.maxY]) {
      for (const z of [bounds.minZ, bounds.maxZ]) {
        const [px, py, pz] = [x - cx, y - cy, z - cz];
        const backProjection = px * bx + py * by + pz * bz;
        distance = Math.max(distance, backProjection + Math.max(
          Math.abs(px * rx + pz * rz) / tanHorizontal,
          Math.abs(px * ux + py * uy + pz * uz) / tanVertical,
          0.15
        ));
      }
    }
  }
  return distance;
}
