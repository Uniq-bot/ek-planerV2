"use client";

import { useMemo } from "react";
import { BufferGeometry, DoubleSide, Shape, ShapeGeometry } from "three";
import type { SceneLoopFloor, SceneRoom } from "@/lib/3d/sceneModel";
import { useOwnedGeometry } from "./useOwnedGeometry";

function makeRectGeometry(widthMm: number, depthMm: number): ShapeGeometry {
  const shape = new Shape();
  const w = widthMm / 1000 / 2;
  const d = depthMm / 1000 / 2;
  shape.moveTo(-w, -d);
  shape.lineTo(w, -d);
  shape.lineTo(w, d);
  shape.lineTo(-w, d);
  shape.closePath();
  return new ShapeGeometry(shape);
}

function makeLoopGeometry(loop: SceneLoopFloor): BufferGeometry {
  const centerX = loop.points.reduce((sum, point) => sum + point.x, 0) / loop.points.length;
  const centerY = loop.points.reduce((sum, point) => sum + point.y, 0) / loop.points.length;
  const shape = new Shape();
  loop.points.forEach((point, index) => {
    const x = (point.x - centerX) / 1000;
    const y = (point.y - centerY) / 1000;
    if (index === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();
  return new ShapeGeometry(shape);
}

function FloorSurface({
  geometry,
  x,
  y,
  z,
  rotation,
  color,
  roughness,
}: {
  geometry: BufferGeometry;
  x: number;
  y: number;
  z: number;
  rotation: number;
  color: string;
  roughness: number;
}) {
  useOwnedGeometry(geometry);

  return (
    <group position={[x, y + 0.003, z]} rotation={[0, rotation, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} geometry={geometry} receiveShadow>
        <meshStandardMaterial color={color} roughness={roughness} side={DoubleSide} />
      </mesh>
    </group>
  );
}

const FLOOR_ROUGHNESS: Record<SceneRoom["floorMaterial"], number> = {
  wood: 0.74,
  tile: 0.3,
  carpet: 0.96,
  concrete: 0.82,
  marble: 0.23,
};

export function RoomFloors({ rooms }: { rooms: SceneRoom[] }) {
  return (
    <>
      {rooms.map((room) => (
        <RoomFloor key={room.id} room={room} />
      ))}
    </>
  );
}

function RoomFloor({ room }: { room: SceneRoom }) {
  const geometry = useMemo(
    () => makeRectGeometry(room.widthMm, room.depthMm),
    [room.widthMm, room.depthMm]
  );
  return (
    <FloorSurface
      geometry={geometry}
      x={room.xMm / 1000}
      y={(room.floorElevationMm + room.elevationMm) / 1000}
      z={-room.yMm / 1000}
      rotation={room.rotationRad}
      color={room.fillColor}
      roughness={FLOOR_ROUGHNESS[room.floorMaterial]}
    />
  );
}

export function LoopFloors({ loops }: { loops: SceneLoopFloor[] }) {
  return (
    <>
      {loops.map((loop) => (
        <LoopFloor key={loop.id} loop={loop} />
      ))}
    </>
  );
}

function LoopFloor({ loop }: { loop: SceneLoopFloor }) {
  const geometry = useMemo(() => makeLoopGeometry(loop), [loop]);
  const centerX = loop.points.reduce((sum, point) => sum + point.x, 0) / loop.points.length;
  const centerY = loop.points.reduce((sum, point) => sum + point.y, 0) / loop.points.length;
  return (
    <FloorSurface
      geometry={geometry}
      x={centerX / 1000}
      y={loop.floorElevationMm / 1000}
      z={-centerY / 1000}
      rotation={0}
      color="#E7E5E4"
      roughness={0.78}
    />
  );
}

export function GroundPlane({
  bounds,
}: {
  bounds: { minX: number; maxX: number; minY: number; minZ: number; maxZ: number };
}) {
  const width = Math.max(4, bounds.maxX - bounds.minX + 3);
  const depth = Math.max(4, bounds.maxZ - bounds.minZ + 3);
  const centerX = (bounds.minX + bounds.maxX) / 2;
  const centerZ = (bounds.minZ + bounds.maxZ) / 2;
  return (
    <mesh
      position={[centerX, bounds.minY - 0.012, centerZ]}
      rotation={[-Math.PI / 2, 0, 0]}
      receiveShadow
    >
      <planeGeometry args={[width, depth]} />
      <meshStandardMaterial color="#F1F3F5" roughness={0.92} />
    </mesh>
  );
}

