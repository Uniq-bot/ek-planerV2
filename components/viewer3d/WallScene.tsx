"use client";

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useLoader, useThree } from "@react-three/fiber";
import type { Mesh, Texture } from "three";
import {
  DoubleSide,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
} from "three";
import type { WallMaterial } from "@/types/objects";
import type { WallMaterialAssignment } from "@/types/objects";
import { getWallTextureById } from "@/lib/wallTextures/catalog";
import { createWallGeometryAtHeight, wallWithEmbeddedSlabEdges } from "@/lib/3d/wallMesh";
import { isWallHiddenByCutaway } from "@/lib/3d/wallVisibility";
import type { SceneWall } from "@/lib/3d/sceneModel";
import { useOwnedGeometry } from "./useOwnedGeometry";
import type { WallViewMode } from "./viewerTypes";

const WALL_STYLE: Record<WallMaterial, { color: string; roughness: number; metalness: number; glass?: boolean }> = {
  concrete: { color: "#CFC9BF", roughness: 0.9, metalness: 0 },
  brick: { color: "#C97868", roughness: 0.96, metalness: 0 },
  drywall: { color: "#E6E8EB", roughness: 0.92, metalness: 0 },
  wood: { color: "#B88954", roughness: 0.76, metalness: 0 },
  stone: { color: "#AAA7A2", roughness: 0.88, metalness: 0 },
  glass: { color: "#A9DCEB", roughness: 0.18, metalness: 0.05, glass: true },
};

const LOW_WALL_HEIGHT_RATIO = 0.45;

function WallTextureMaterial({
  assignment,
}: {
  assignment: WallMaterialAssignment;
}) {
  const asset = getWallTextureById(assignment.textureAssetId);
  if (!asset) return null;
  return <LoadedWallTextureMaterial assignment={assignment} asset={asset} />;
}

function LoadedWallTextureMaterial({
  assignment,
  asset,
}: {
  assignment: WallMaterialAssignment;
  asset: NonNullable<ReturnType<typeof getWallTextureById>>;
}) {
  const urls = useMemo(
    () => [asset.baseColorUrl, asset.normalMapUrl, asset.roughnessMapUrl].filter(
      (url): url is string => Boolean(url)
    ),
    [asset.baseColorUrl, asset.normalMapUrl, asset.roughnessMapUrl]
  );
  const loaded = useLoader(TextureLoader, urls);
  const configured = useMemo(() => {
    let index = 0;
    const configure = (source: Texture, isColor: boolean) => {
      const texture = source.clone();
      texture.wrapS = RepeatWrapping;
      texture.wrapT = RepeatWrapping;
      texture.repeat.set(1 / assignment.scaleX, 1 / assignment.scaleY);
      texture.colorSpace = isColor ? SRGBColorSpace : NoColorSpace;
      texture.needsUpdate = true;
      return texture;
    };
    const map = configure(loaded[index++], true);
    const normalMap = asset.normalMapUrl ? configure(loaded[index++], false) : undefined;
    const roughnessMap = asset.roughnessMapUrl ? configure(loaded[index++], false) : undefined;
    return { map, normalMap, roughnessMap };
  }, [loaded, asset.normalMapUrl, asset.roughnessMapUrl, assignment.scaleX, assignment.scaleY]);

  useEffect(
    () => () => {
      configured.map.dispose();
      configured.normalMap?.dispose();
      configured.roughnessMap?.dispose();
    },
    [configured]
  );

  return (
    <meshStandardMaterial
      map={configured.map}
      normalMap={configured.normalMap}
      roughnessMap={configured.roughnessMap}
      color={assignment.colorTint ?? "#FFFFFF"}
      roughness={assignment.roughness}
      metalness={0}
      side={DoubleSide}
    />
  );
}

function getGeometrySignature(wall: SceneWall): string {
  return [
    wall.xMm,
    wall.yMm,
    wall.widthMm,
    wall.depthMm,
    wall.heightMm,
    wall.floorSlabEmbedMm,
    wall.ceilingSlabEmbedMm,
    wall.rotationRad,
    ...wall.renderSegments.flatMap((segment) => [
      segment.sourceStartMm,
      segment.sourceEndMm,
      segment.startConnected,
      segment.endConnected,
      segment.startJunction,
      segment.endJunction,
      ...segment.points.flatMap((point) => [point.x, point.y]),
      segment.startCenter.x,
      segment.startCenter.y,
      segment.endCenter.x,
      segment.endCenter.y,
    ]),
    ...wall.openings.flatMap((opening) => [
      opening.id,
      opening.widthMm,
      opening.heightMm,
      opening.sillFromWallBaseMm,
      opening.offsetFromWallCenterMm,
    ]),
  ].join(":");
}

function WallMesh({
  wall,
  mode,
  target,
}: {
  wall: SceneWall;
  mode: WallViewMode;
  target: { x: number; z: number };
}) {
  const meshRef = useRef<Mesh>(null);
  const localCameraPosition = useRef(new Vector3());
  const closestPoint = useRef(new Vector3());
  const camera = useThree((state) => state.camera);
  const sourceGeometrySignature = getGeometrySignature(wall);
  const renderWall = useMemo(
    () => wallWithEmbeddedSlabEdges(wall),
    [wall]
  );
  const displayHeightMm = mode === "low"
    ? renderWall.heightMm * LOW_WALL_HEIGHT_RATIO
    : renderWall.heightMm;
  const geometrySignature = `${sourceGeometrySignature}:${displayHeightMm}`;
  const geometry = useMemo(
    () => createWallGeometryAtHeight(renderWall, displayHeightMm),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [geometrySignature, renderWall]
  );
  useOwnedGeometry(geometry);
  const style = WALL_STYLE[wall.material];
  const assignment = wall.wallMaterial;
  const color = assignment?.colorTint ?? wall.color ?? style.color;
  const hasTexture = Boolean(assignment?.textureAssetId && getWallTextureById(assignment.textureAssetId));

  useFrame(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const visible = mode !== "cutaway" || !isWallHiddenByCutaway(wall, camera.position, target);
    if (mesh.visible !== visible) mesh.visible = visible;

    if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox;
    if (!box) return;

    const cameraInWallSpace = mesh.worldToLocal(localCameraPosition.current.copy(camera.position));
    const nearestPoint = box.clampPoint(cameraInWallSpace, closestPoint.current);
    const distance = cameraInWallSpace.distanceTo(nearestPoint);
    const fadeProgress = Math.max(0, Math.min(1, (distance - 0.65) / (3.5 - 0.65)));
    const easedFade = fadeProgress * fadeProgress * (3 - 2 * fadeProgress);
    const wallOpacity = mode === "cutaway" ? 0.18 + easedFade * 0.82 : 1;
    const opacity = style.glass ? wallOpacity * 0.48 : wallOpacity;
    const transparent = Boolean(style.glass) || wallOpacity < 0.999;
    const depthWrite = !transparent;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const castShadow = wallOpacity > 0.7;

    if (mesh.castShadow !== castShadow) mesh.castShadow = castShadow;

    materials.forEach((material) => {
      if (material.opacity !== opacity) material.opacity = opacity;
      if (material.transparent !== transparent) {
        material.transparent = transparent;
        material.needsUpdate = true;
      }
      if (material.depthWrite !== depthWrite) material.depthWrite = depthWrite;
    });
  });

  return (
    <mesh
      ref={meshRef}
      position={[
        wall.xMm / 1000,
        (wall.floorElevationMm + renderWall.elevationMm) / 1000,
        -wall.yMm / 1000,
      ]}
      rotation={[0, wall.rotationRad, 0]}
      castShadow
      receiveShadow
      userData={{ planObjectId: wall.id }}
    >
      <primitive object={geometry} attach="geometry" dispose={null} />
      {hasTexture && assignment ? (
        <WallTextureMaterial assignment={assignment} />
      ) : (
        <meshStandardMaterial
          color={color}
          roughness={assignment?.roughness ?? style.roughness}
          metalness={style.metalness}
          transparent={Boolean(style.glass)}
          opacity={style.glass ? 0.48 : 1}
          depthWrite={!style.glass}
          side={DoubleSide}
        />
      )}
    </mesh>
  );
}

export function WallScene({
  walls,
  mode,
  target,
}: {
  walls: SceneWall[];
  mode: WallViewMode;
  target: { x: number; z: number };
}) {
  return (
    <group>
      {walls.map((wall) => (
        <WallMesh key={wall.id} wall={wall} mode={mode} target={target} />
      ))}
    </group>
  );
}
