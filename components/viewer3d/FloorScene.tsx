"use client";

import { useEffect, useMemo } from "react";
import { useLoader } from "@react-three/fiber";
import {
  DataTexture,
  DoubleSide,
  LinearFilter,
  LinearMipmapLinearFilter,
  RGBAFormat,
  RepeatWrapping,
  SRGBColorSpace,
  Shape,
  Texture,
  TextureLoader,
} from "three";
import type {
  SceneFloorOpening,
  SceneLoopFloor,
  SceneRoom,
  SceneStructuralSlab,
} from "@/lib/3d/sceneModel";
import { isPolygonContained, rectanglePolygon } from "@/lib/geometry/floorOpening";
import { createSlabPrismGeometry, createSlabShape, perimeterAfterInset } from "@/lib/geometry/slabShape";
import { getFloorTextureById } from "@/lib/floorTextures/catalog";
import { useOwnedGeometry } from "./useOwnedGeometry";

const EMPTY_POLYGON: Array<{ x: number; y: number }> = [];

function createWoodTexture(): DataTexture {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const boards = [
    [178, 139, 82], [189, 150, 91], [169, 128, 72], [184, 145, 88],
    [195, 157, 97], [174, 133, 77], [187, 147, 87], [180, 138, 79],
  ];

  for (let y = 0; y < size; y++) {
    const row = Math.floor(y / 32) % boards.length;
    const rowOffset = row % 2 === 0 ? 0 : 64;
    const boardY = y % 32;
    for (let x = 0; x < size; x++) {
      const boardX = (x + rowOffset) % 128;
      const seam = boardY < 2 || boardX < 2 || boardX > 125;
      const grain = Math.sin(x * 0.15 + Math.sin(x * 0.035) * 3 + row * 0.7) * 7 +
        Math.sin(x * 0.027 + y * 0.19) * 3;
      const variation = seam ? -34 : grain;
      const index = (y * size + x) * 4;
      data[index] = Math.max(0, Math.min(255, boards[row][0] + variation));
      data[index + 1] = Math.max(0, Math.min(255, boards[row][1] + variation));
      data[index + 2] = Math.max(0, Math.min(255, boards[row][2] + variation));
      data[index + 3] = 255;
    }
  }

  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(0.5, 0.5);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.anisotropy = 8;
  texture.colorSpace = SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

// Shared across room floors and roof finishes; component cleanup must not dispose it.
const WOOD_TEXTURE = createWoodTexture();

function containedOpenings(
  floorId: string,
  footprint: Array<{ x: number; y: number }>,
  insetMm: number,
  openings: SceneFloorOpening[],
  surface: "floor" | "ceiling" = "floor"
): SceneFloorOpening[] {
  const perimeter = perimeterAfterInset(footprint, insetMm);
  return openings.filter((opening) =>
    (surface === "ceiling"
      ? opening.surface === "ceiling" && opening.floorId === floorId || opening.ceilingFloorId === floorId
      : opening.surface !== "ceiling" && opening.floorId === floorId) &&
    isPolygonContained(opening.points, perimeter)
  );
}

function SlabMesh({
  shape,
  thicknessMm,
  topY,
  x,
  z,
  rotation,
  color,
  sideColor,
  roughness,
  map,
  objectId,
}: {
  shape: Shape;
  thicknessMm: number;
  topY: number;
  x: number;
  z: number;
  rotation: number;
  color: string;
  sideColor: string;
  roughness: number;
  map?: Texture;
  objectId?: string;
}) {
  const thickness = Math.max(1, thicknessMm) / 1000;
  const geometry = useMemo(() => createSlabPrismGeometry(shape, thickness * 1000), [shape, thickness]);
  useOwnedGeometry(geometry);

  return (
    <group position={[x, topY - thickness, z]} rotation={[0, rotation, 0]} userData={objectId ? { planObjectId: objectId } : undefined}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} castShadow receiveShadow>
        <primitive object={geometry} attach="geometry" dispose={null} />
        <meshStandardMaterial attach="material-0" color={color} roughness={roughness} map={map} side={DoubleSide} />
        <meshStandardMaterial attach="material-1" color={sideColor} roughness={0.88} side={DoubleSide} />
      </mesh>
    </group>
  );
}

const FLOOR_ROUGHNESS: Record<SceneRoom["floorMaterial"], number> = {
  wood: 0.68,
  tile: 0.3,
  carpet: 0.96,
  concrete: 0.82,
  marble: 0.23,
};

function roomFloorColor(room: SceneRoom): string {
  if (room.floorMaterial === "wood") return "#FFFFFF";
  if (room.floorMaterial === "concrete") return "#C6C3BD";
  if (room.floorMaterial === "marble") return "#E4E5E4";
  if (room.floorMaterial === "tile") return "#D6D1C7";
  return room.fillColor;
}

export function RoomFloors({ rooms, openings }: { rooms: SceneRoom[]; openings: SceneFloorOpening[] }) {
  return <>{rooms.filter((room) => room.floorSurfaceEnabled).map((room) => (
    <RoomFloor
      key={room.id}
      room={room}
      openings={openings}
      regions={rooms.filter((candidate) => candidate.floorRegionParentId === room.id)}
    />
  ))}</>;
}

export function StructuralSlabs({ slabs, openings }: { slabs: SceneStructuralSlab[]; openings: SceneFloorOpening[] }) {
  return <>{slabs.map((slab) => <StructuralSlab key={slab.id} slab={slab} openings={openings} />)}</>;
}

function RoomFloor({ room, openings, regions }: { room: SceneRoom; openings: SceneFloorOpening[]; regions: SceneRoom[] }) {
  const footprint = useMemo(
    () => room.footprint ?? rectanglePolygon(room.xMm, room.yMm, room.widthMm, room.depthMm, room.rotationRad * 180 / Math.PI),
    [room.footprint, room.xMm, room.yMm, room.widthMm, room.depthMm, room.rotationRad]
  );
  const floorOpenings = useMemo(
    () => containedOpenings(room.floorId, footprint, room.slabInsetMm, openings),
    [room.floorId, footprint, room.slabInsetMm, openings]
  );
  const regionFootprints = useMemo(
    () => regions.map((region) => region.footprint ?? rectanglePolygon(
      region.xMm,
      region.yMm,
      region.widthMm,
      region.depthMm,
      region.rotationRad * 180 / Math.PI
    )),
    [regions]
  );
  const shape = useMemo(() => createSlabShape({
    footprint,
    centerX: room.xMm,
    centerY: room.yMm,
    rotation: room.rotationRad,
    insetMm: room.slabInsetMm,
    openings: [...floorOpenings.map((opening) => opening.points), ...regionFootprints],
  }), [footprint, room.xMm, room.yMm, room.rotationRad, room.slabInsetMm, floorOpenings, regionFootprints]);
  const floorY = (room.floorElevationMm + room.elevationMm) / 1000;
  const floorTexture = getFloorTextureById(room.floorTextureId);

  if (floorTexture) {
    return (
      <TexturedRoomFloor
        room={room}
        shape={shape}
        x={room.xMm / 1000}
        topY={floorY}
        z={-room.yMm / 1000}
        rotation={room.rotationRad}
        textureUrl={floorTexture.baseColorUrl}
        roughness={floorTexture.defaultRoughness}
      />
    );
  }

  return (
    <SlabMesh
      objectId={room.id}
      shape={shape}
      x={room.xMm / 1000}
      topY={floorY}
      z={-room.yMm / 1000}
      rotation={room.rotationRad}
      thicknessMm={room.slabThicknessMm}
      color={roomFloorColor(room)}
      sideColor="#B8B3A9"
      roughness={FLOOR_ROUGHNESS[room.floorMaterial]}
      map={room.floorMaterial === "wood" ? WOOD_TEXTURE : undefined}
    />
  );
}

function TexturedRoomFloor({
  room,
  shape,
  x,
  topY,
  z,
  rotation,
  textureUrl,
  roughness,
}: {
  room: SceneRoom;
  shape: Shape;
  x: number;
  topY: number;
  z: number;
  rotation: number;
  textureUrl: string;
  roughness: number;
}) {
  const loadedTexture = useLoader(TextureLoader, textureUrl);
  const map = useMemo(() => {
    const texture = loadedTexture.clone();
    texture.colorSpace = SRGBColorSpace;
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.repeat.set(0.5, 0.5);
    texture.anisotropy = 8;
    texture.needsUpdate = true;
    return texture;
  }, [loadedTexture]);
  useEffect(() => () => map.dispose(), [map]);

  return (
    <SlabMesh
      objectId={room.id}
      shape={shape}
      x={x}
      topY={topY}
      z={z}
      rotation={rotation}
      thicknessMm={room.slabThicknessMm}
      color="#FFFFFF"
      sideColor="#B8B3A9"
      roughness={roughness}
      map={map}
    />
  );
}

export function RoomCeilings({ rooms, openings }: { rooms: SceneRoom[]; openings: SceneFloorOpening[] }) {
  return (
    <>
      {rooms.filter((room) => !room.manualFloor && !room.hasSlabAbove && room.ceilingElevationMm > room.floorElevationMm).map((room) => (
        <RoomCeiling key={room.id} room={room} openings={openings} />
      ))}
    </>
  );
}

function RoomCeiling({ room, openings }: { room: SceneRoom; openings: SceneFloorOpening[] }) {
  const footprint = useMemo(
    () => room.footprint ?? rectanglePolygon(room.xMm, room.yMm, room.widthMm, room.depthMm, room.rotationRad * 180 / Math.PI),
    [room.footprint, room.xMm, room.yMm, room.widthMm, room.depthMm, room.rotationRad]
  );
  const ceilingOpenings = useMemo(
    () => containedOpenings(room.floorId, footprint, room.slabInsetMm, openings, "ceiling"),
    [room.floorId, footprint, room.slabInsetMm, openings]
  );
  const shape = useMemo(() => createSlabShape({
    footprint,
    centerX: room.xMm,
    centerY: room.yMm,
    rotation: room.rotationRad,
    insetMm: room.slabInsetMm,
    openings: ceilingOpenings.map((opening) => opening.points),
  }), [footprint, room.xMm, room.yMm, room.rotationRad, room.slabInsetMm, ceilingOpenings]);
  return (
    <SlabMesh
      objectId={room.id}
      shape={shape}
      x={room.xMm / 1000}
      topY={(room.ceilingElevationMm + room.ceilingThicknessMm) / 1000}
      z={-room.yMm / 1000}
      rotation={room.rotationRad}
      thicknessMm={room.ceilingThicknessMm}
      color="#E3E0D9"
      sideColor="#C5C1B9"
      roughness={0.85}
    />
  );
}

export function LoopFloors({ loops, openings, rooms }: { loops: SceneLoopFloor[]; openings: SceneFloorOpening[]; rooms: SceneRoom[] }) {
  return <>{loops.map((loop) => (
    <LoopFloor
      key={loop.id}
      loop={loop}
      openings={openings}
      regions={rooms.filter((room) => room.floorRegionParentId === loop.id)}
    />
  ))}</>;
}

function LoopFloor({ loop, openings, regions }: { loop: SceneLoopFloor; openings: SceneFloorOpening[]; regions: SceneRoom[] }) {
  const centerX = loop.points.reduce((sum, point) => sum + point.x, 0) / loop.points.length;
  const centerY = loop.points.reduce((sum, point) => sum + point.y, 0) / loop.points.length;
  const floorOpenings = useMemo(
    () => containedOpenings(loop.floorId, loop.points, loop.slabInsetMm, openings),
    [loop.floorId, loop.points, loop.slabInsetMm, openings]
  );
  const regionFootprints = useMemo(
    () => regions.map((region) => region.footprint ?? rectanglePolygon(
      region.xMm,
      region.yMm,
      region.widthMm,
      region.depthMm,
      region.rotationRad * 180 / Math.PI
    )),
    [regions]
  );
  const shape = useMemo(() => createSlabShape({
    footprint: loop.points,
    centerX,
    centerY,
    rotation: 0,
    insetMm: loop.slabInsetMm,
    openings: [...floorOpenings.map((opening) => opening.points), ...regionFootprints],
  }), [loop.points, centerX, centerY, loop.slabInsetMm, floorOpenings, regionFootprints]);

  return (
    <SlabMesh
      shape={shape}
      x={centerX / 1000}
      topY={loop.floorElevationMm / 1000}
      z={-centerY / 1000}
      rotation={0}
      thicknessMm={loop.slabThicknessMm}
      color="#B89663"
      sideColor="#9C8B72"
      roughness={0.7}
      map={WOOD_TEXTURE}
    />
  );
}

export function LoopCeilings({ loops, openings }: { loops: SceneLoopFloor[]; openings: SceneFloorOpening[] }) {
  return (
    <>
      {loops.filter((loop) => !loop.hasSlabAbove && loop.ceilingElevationMm > loop.floorElevationMm).map((loop) => (
        <LoopCeiling key={loop.id} loop={loop} openings={openings} />
      ))}
    </>
  );
}

function LoopCeiling({ loop, openings }: { loop: SceneLoopFloor; openings: SceneFloorOpening[] }) {
  const centerX = loop.points.reduce((sum, point) => sum + point.x, 0) / loop.points.length;
  const centerY = loop.points.reduce((sum, point) => sum + point.y, 0) / loop.points.length;
  const ceilingOpenings = useMemo(
    () => containedOpenings(loop.floorId, loop.points, loop.slabInsetMm, openings, "ceiling"),
    [loop.floorId, loop.points, loop.slabInsetMm, openings]
  );
  const shape = useMemo(() => createSlabShape({
    footprint: loop.points,
    centerX,
    centerY,
    rotation: 0,
    insetMm: loop.slabInsetMm,
    openings: ceilingOpenings.map((opening) => opening.points),
  }), [loop.points, centerX, centerY, loop.slabInsetMm, ceilingOpenings]);
  return (
    <SlabMesh
      shape={shape}
      x={centerX / 1000}
      topY={(loop.ceilingElevationMm + loop.ceilingThicknessMm) / 1000}
      z={-centerY / 1000}
      rotation={0}
      thicknessMm={loop.ceilingThicknessMm}
      color="#E3E0D9"
      sideColor="#C5C1B9"
      roughness={0.85}
    />
  );
}

function StructuralSlab({ slab, openings }: { slab: SceneStructuralSlab; openings: SceneFloorOpening[] }) {
  const isRect = slab.xMm !== undefined && slab.yMm !== undefined &&
    slab.widthMm !== undefined && slab.depthMm !== undefined;
  const points = slab.points ?? EMPTY_POLYGON;
  const centerX = isRect
    ? slab.xMm as number
    : points.reduce((sum, point) => sum + point.x, 0) / Math.max(points.length, 1);
  const centerY = isRect
    ? slab.yMm as number
    : points.reduce((sum, point) => sum + point.y, 0) / Math.max(points.length, 1);
  const rotation = slab.rotationRad ?? 0;
  const footprint = isRect
    ? rectanglePolygon(centerX, centerY, slab.widthMm as number, slab.depthMm as number, rotation * 180 / Math.PI)
    : points;
  const floorOpenings = useMemo(
    () => containedOpenings(slab.floorId, footprint, slab.insetMm, openings),
    [slab.floorId, footprint, slab.insetMm, openings]
  );
  const shape = useMemo(() => createSlabShape({
    footprint,
    centerX,
    centerY,
    rotation,
    insetMm: slab.insetMm,
    openings: [
      ...floorOpenings
        .filter((opening) => !(slab.finishRegions ?? []).some((region) => isPolygonContained(opening.points, region)))
        .map((opening) => opening.points),
      ...(slab.finishRegions ?? []),
    ],
  }), [footprint, centerX, centerY, rotation, slab.insetMm, slab.finishRegions, floorOpenings]);
  if (!isRect && points.length < 3) return null;
  return (
    <SlabMesh
      shape={shape}
      x={centerX / 1000}
      topY={slab.floorElevationMm / 1000}
      z={-centerY / 1000}
      rotation={rotation}
      objectId={slab.id}
      thicknessMm={slab.thicknessMm}
      color="#C9C4B9"
      sideColor="#AFA99D"
      roughness={0.86}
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
      <shadowMaterial transparent opacity={0.16} />
    </mesh>
  );
}
