"use client";

import { useMemo } from "react";
import { DoubleSide } from "three";
import type { WallMaterial } from "@/types/objects";
import { createWallGeometry } from "@/lib/3d/wallMesh";
import type { SceneWall } from "@/lib/3d/sceneModel";
import { useOwnedGeometry } from "./useOwnedGeometry";

const WALL_STYLE: Record<WallMaterial, { color: string; roughness: number; metalness: number; glass?: boolean }> = {
  concrete: { color: "#CFC9BF", roughness: 0.9, metalness: 0 },
  brick: { color: "#C97868", roughness: 0.96, metalness: 0 },
  drywall: { color: "#E6E8EB", roughness: 0.92, metalness: 0 },
  wood: { color: "#B88954", roughness: 0.76, metalness: 0 },
  stone: { color: "#AAA7A2", roughness: 0.88, metalness: 0 },
  glass: { color: "#A9DCEB", roughness: 0.18, metalness: 0.05, glass: true },
};

function getOpeningSignature(wall: SceneWall): string {
  return wall.openings
    .map((opening) =>
      [
        opening.id,
        opening.widthMm,
        opening.heightMm,
        opening.sillFromWallBaseMm,
        opening.offsetFromWallCenterMm,
      ].join(":")
    )
    .join("|");
}

function WallMesh({ wall }: { wall: SceneWall }) {
  const openingsSignature = getOpeningSignature(wall);
  const geometry = useMemo(
    () => createWallGeometry(wall),
    // The derived wall object is recreated with scene models; these scalar values and
    // the opening signature cover every geometry input without rebuilding by identity.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      wall.widthMm,
      wall.depthMm,
      wall.heightMm,
      wall.startConnected,
      wall.endConnected,
      // The signature includes every opening value that changes cutout geometry.
      openingsSignature,
    ]
  );
  useOwnedGeometry(geometry);

  const style = WALL_STYLE[wall.material];
  const color = wall.color ?? style.color;

  return (
    <mesh
      position={[
        wall.xMm / 1000,
        (wall.floorElevationMm + wall.elevationMm) / 1000,
        -wall.yMm / 1000,
      ]}
      rotation={[0, wall.rotationRad, 0]}
      castShadow
      receiveShadow
      userData={{ planObjectId: wall.id }}
    >
      <primitive object={geometry} attach="geometry" dispose={null} />
      <meshStandardMaterial
        color={color}
        roughness={style.roughness}
        metalness={style.metalness}
        transparent={style.glass}
        opacity={style.glass ? 0.48 : 1}
        depthWrite={!style.glass}
        side={DoubleSide}
      />
    </mesh>
  );
}

export function WallScene({ walls }: { walls: SceneWall[] }) {
  return (
    <group>
      {walls.map((wall) => (
        <WallMesh key={wall.id} wall={wall} />
      ))}
    </group>
  );
}
