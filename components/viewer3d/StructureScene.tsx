"use client";

import { useCallback, useEffect, useMemo } from "react";
import { useLoader } from "@react-three/fiber";
import type { Texture } from "three";
import { CatmullRomCurve3, DoubleSide, ExtrudeGeometry, NoColorSpace, Quaternion, RepeatWrapping, Shape, SRGBColorSpace, TextureLoader, TubeGeometry, Vector3 } from "three";
import { getWallTextureById } from "@/lib/wallTextures/catalog";
import type { WallMaterialAssignment } from "@/types/objects";
import { stairTreads, stairLandings, type StairTreadLayout, type StairLandingLayout } from "@/lib/3d/stairLayout";
import type { SceneStructure } from "@/lib/3d/sceneModel";
import { createColumnGeometry } from "@/lib/3d/columnGeometry";
import { useOwnedGeometry } from "./useOwnedGeometry";

interface StairTextureMaps {
  map: Texture;
  normalMap?: Texture;
  roughnessMap?: Texture;
}

function StairSurfaceMaterial({ item, maps }: { item: SceneStructure; maps?: StairTextureMaps }) {
  const defaultColor = item.material === "steel" ? "#85929B" : "#A9A69F";
  return (
    <meshStandardMaterial
      color={item.stairFinish?.colorTint ?? item.fillColor ?? defaultColor}
      roughness={item.stairFinish?.roughness ?? (item.material === "steel" ? 0.36 : 0.82)}
      metalness={item.material === "steel" ? 0.65 : 0.04}
      map={maps?.map}
      normalMap={maps?.normalMap}
      roughnessMap={maps?.roughnessMap}
      side={DoubleSide}
    />
  );
}

function TexturedStructureItem({
  item,
  assignment,
  asset,
}: {
  item: SceneStructure;
  assignment: WallMaterialAssignment;
  asset: NonNullable<ReturnType<typeof getWallTextureById>>;
}) {
  const urls = useMemo(
    () => [asset.baseColorUrl, asset.normalMapUrl, asset.roughnessMapUrl].filter((url): url is string => Boolean(url)),
    [asset.baseColorUrl, asset.normalMapUrl, asset.roughnessMapUrl]
  );
  const loaded = useLoader(TextureLoader, urls);
  const maps = useMemo(() => {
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
    return {
      map: configure(loaded[index++], true),
      normalMap: asset.normalMapUrl ? configure(loaded[index++], false) : undefined,
      roughnessMap: asset.roughnessMapUrl ? configure(loaded[index++], false) : undefined,
    };
  }, [loaded, asset.normalMapUrl, asset.roughnessMapUrl, assignment.scaleX, assignment.scaleY]);

  useEffect(() => () => {
    maps.map.dispose();
    maps.normalMap?.dispose();
    maps.roughnessMap?.dispose();
  }, [maps]);

  return <StructureItemMesh item={item} textureMaps={maps} />;
}

function StructureItem({ item }: { item: SceneStructure }) {
  const assignment = item.type === "stairs" ? item.stairFinish : item.type === "column" ? item.columnFinish : undefined;
  const asset = getWallTextureById(assignment?.textureAssetId);
  return assignment && asset
    ? <TexturedStructureItem item={item} assignment={assignment} asset={asset} />
    : <StructureItemMesh item={item} />;
}

function spiralStepGeometry(innerRadius: number, outerRadius: number, start: number, end: number, thickness: number) {
  const shape = new Shape();
  const segments = 10;
  shape.moveTo(outerRadius * Math.cos(start), -outerRadius * Math.sin(start));
  for (let i = 1; i <= segments; i++) {
    const angle = start + (end - start) * i / segments;
    shape.lineTo(outerRadius * Math.cos(angle), -outerRadius * Math.sin(angle));
  }
  for (let i = segments; i >= 0; i--) {
    const angle = start + (end - start) * i / segments;
    shape.lineTo(innerRadius * Math.cos(angle), -innerRadius * Math.sin(angle));
  }
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 4 });
  geometry.rotateX(-Math.PI / 2);
  geometry.computeVertexNormals();
  return geometry;
}

function SpiralTread({
  item,
  index,
  count,
  innerRadius,
  outerRadius,
  height,
  thickness,
  direction,
  textureMaps,
}: {
  item: SceneStructure;
  index: number;
  count: number;
  innerRadius: number;
  outerRadius: number;
  height: number;
  thickness: number;
  direction: number;
  textureMaps?: StairTextureMaps;
}) {
  const turns = item.spiralTurns ?? 1;
  const angularStep = Math.PI * 2 * turns / count;
  const start = -Math.PI / 2 + direction * angularStep * index;
  const end = start + direction * angularStep * 0.94;
  const geometry = useMemo(
    () => spiralStepGeometry(innerRadius, outerRadius, start, end, thickness),
    [innerRadius, outerRadius, start, end, thickness]
  );
  useOwnedGeometry(geometry);
  const rise = height * (index + 1) / count;
  return (
    <mesh position={[0, rise - thickness, 0]} castShadow receiveShadow>
      <primitive object={geometry} attach="geometry" dispose={null} />
      <StairSurfaceMaterial item={item} maps={textureMaps} />
    </mesh>
  );
}

function SpiralRailTube({
  points,
  thickness,
  color,
  metalness,
  roughness,
}: {
  points: Vector3[];
  thickness: number;
  color: string;
  metalness: number;
  roughness: number;
}) {
  const geometry = useMemo(
    () => new TubeGeometry(new CatmullRomCurve3(points), Math.max(48, points.length * 3), thickness / 2, 8, false),
    [points, thickness]
  );
  useOwnedGeometry(geometry);
  return <mesh castShadow><primitive object={geometry} attach="geometry" dispose={null} /><meshStandardMaterial color={color} metalness={metalness} roughness={roughness} /></mesh>;
}

function SpiralExitLanding({ item, height, innerRadius, outerRadius, textureMaps }: {
  item: SceneStructure;
  height: number;
  innerRadius: number;
  outerRadius: number;
  textureMaps?: StairTextureMaps;
}) {
  if (item.openingAuto === false) return null;
  const count = Math.max(6, Math.min(60, item.stepCount ?? Math.ceil(height / 0.18)));
  const turns = item.spiralTurns ?? 1;
  const direction = item.clockwise === false ? -1 : 1;
  const angularStep = Math.PI * 2 * turns / count;
  const exitAngle = -Math.PI / 2 + direction * angularStep * (count - 1 + 0.94);
  const clearance = Math.max(0, (item.openingClearanceMm ?? 100) / 1000);
  const poleRadius = item.centralPoleEnabled === false ? 0 : (item.centralPoleRadiusMm ?? 80) / 1000;
  const openingRadius = Math.max(outerRadius, poleRadius) + clearance;
  const exitRadius = item.stairOpeningShape === "square"
    ? openingRadius / Math.max(Math.abs(Math.cos(exitAngle)), Math.abs(Math.sin(exitAngle)))
    : openingRadius;
  const startRadius = Math.max(innerRadius, outerRadius - 0.05);
  const length = Math.max(0.04, exitRadius - startRadius);
  const centerRadius = startRadius + length / 2;
  const landingWidth = Math.min(0.9, Math.max(0.65, outerRadius - innerRadius));
  const thickness = Math.max(0.04, (item.treadThicknessMm ?? 50) / 1000);

  return (
    <mesh
      position={[Math.cos(exitAngle) * centerRadius, height - thickness / 2, Math.sin(exitAngle) * centerRadius]}
      rotation={[0, -exitAngle, 0]}
      castShadow
      receiveShadow
    >
      <boxGeometry args={[length, thickness, landingWidth]} />
      <StairSurfaceMaterial item={item} maps={textureMaps} />
    </mesh>
  );
}

function SpiralStaircase({ item, height, textureMaps }: { item: SceneStructure; height: number; textureMaps?: StairTextureMaps }) {
  const count = Math.max(6, Math.min(60, item.stepCount ?? Math.ceil(height / 0.18)));
  const outerRadius = Math.max(0.35, (item.spiralOuterRadiusMm ?? Math.min(item.widthMm, item.depthMm) / 2) / 1000);
  const innerRadius = Math.min(outerRadius * 0.55, Math.max(0.04, (item.spiralInnerRadiusMm ?? (item.centralPoleRadiusMm ?? 80) + 35) / 1000));
  const treadThickness = Math.max(0.02, (item.treadThicknessMm ?? 50) / 1000);
  const poleRadius = Math.max(0.02, (item.centralPoleRadiusMm ?? 80) / 1000);
  const railHeight = Math.max(0.7, (item.railingHeightMm ?? 900) / 1000);
  const railThickness = Math.max(0.025, (item.handrailThicknessMm ?? 45) / 1000);
  const direction = item.clockwise === false ? -1 : 1;
  const turns = item.spiralTurns ?? 1;
  const angularSpan = Math.PI * 2 * turns;
  const railingColor = item.railingColor ?? (item.railingMaterial === "wood" ? "#8B5E3C" : item.railingMaterial === "glass" ? "#B7DDE8" : "#475569");
  const railingStyle = item.railingStyle ?? "vertical-metal";
  const metalness = item.railingMaterial === "stainless" ? 0.78 : item.railingMaterial === "black-steel" ? 0.58 : 0.05;
  const roughness = item.railingMaterial === "wood" ? 0.62 : 0.3;
  const pointAt = useCallback((radius: number, progress: number, lift = railHeight) => {
    const angle = -Math.PI / 2 + direction * angularSpan * progress;
    return new Vector3(Math.cos(angle) * radius, height * progress + lift, Math.sin(angle) * radius);
  }, [direction, angularSpan, height, railHeight]);
  const outerRailPoints = useMemo(
    () => Array.from({ length: Math.max(32, count * 4) + 1 }, (_, index) => pointAt(outerRadius, index / Math.max(32, count * 4))),
    [outerRadius, count, pointAt]
  );
  const exitGapPointCount = Math.max(1, Math.ceil((outerRailPoints.length - 1) / count));
  const outerGuardPoints = outerRailPoints.slice(0, Math.max(2, outerRailPoints.length - exitGapPointCount));
  const exitGapStartProgress = Math.max(0, 1 - 1 / count);
  const innerRailPoints = useMemo(
    () => Array.from({ length: Math.max(32, count * 4) + 1 }, (_, index) => pointAt(innerRadius, index / Math.max(32, count * 4))),
    [innerRadius, count, pointAt]
  );
  const balusterCount = Math.max(count, Math.ceil(outerRadius * angularSpan / Math.max(0.08, (item.balusterSpacingMm ?? 110) / 1000)));
  const patternRails = railingStyle === "horizontal-bars" ? 5 : railingStyle === "cable" ? 4 : 0;
  const styleColor = railingColor;

  return (
    <group>
      {item.centralPoleEnabled !== false && (
        <>
          <mesh position={[0, height / 2, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[poleRadius, poleRadius * 1.12, height + 0.06, 32]} />
            <meshStandardMaterial color={item.centralPoleMaterial === "wood" ? "#8B5E3C" : item.centralPoleMaterial === "concrete" ? "#8A8D8D" : "#525B63"} metalness={item.centralPoleMaterial === "steel" ? 0.72 : 0.03} roughness={0.52} />
          </mesh>
          <mesh position={[0, 0.025, 0]} castShadow>
            <cylinderGeometry args={[poleRadius * 1.7, poleRadius * 1.7, 0.05, 32]} />
            <meshStandardMaterial color="#626A70" metalness={0.72} roughness={0.4} />
          </mesh>
          {Array.from({ length: count }, (_, index) => (
            <mesh key={`collar-${index}`} position={[0, height * (index + 1) / count - 0.025, 0]}>
              <cylinderGeometry args={[poleRadius * 1.2, poleRadius * 1.2, 0.035, 24]} />
              <meshStandardMaterial color="#70777C" metalness={0.7} roughness={0.42} />
            </mesh>
          ))}
        </>
      )}
      {Array.from({ length: count }, (_, index) => (
        <SpiralTread key={`tread-${index}`} item={item} index={index} count={count} innerRadius={innerRadius} outerRadius={outerRadius} height={height} thickness={treadThickness} direction={direction} textureMaps={textureMaps} />
      ))}
      <SpiralExitLanding item={item} height={height} innerRadius={innerRadius} outerRadius={outerRadius} textureMaps={textureMaps} />
      {item.outerRailingEnabled !== false && (
        <>
          {patternRails > 0 && Array.from({ length: patternRails }, (_, railIndex) => {
            const offset = railHeight * (railIndex + 1) / (patternRails + 1);
            const points = outerGuardPoints.map((point) => new Vector3(point.x, point.y - railHeight + offset, point.z));
            return <SpiralRailTube key={`outer-bar-${railIndex}`} points={points} thickness={railingStyle === "cable" ? 0.012 : 0.022} color={styleColor} metalness={metalness} roughness={roughness} />;
          })}
          {(railingStyle === "vertical-metal" || railingStyle === "wood-balusters") && Array.from({ length: balusterCount + 1 }, (_, index) => {
            const progress = index / balusterCount;
            const angle = -Math.PI / 2 + direction * angularSpan * progress;
            const base = height * progress + 0.03;
            const top = height * progress + railHeight;
            const radius = outerRadius * 0.985;
            if (progress > exitGapStartProgress) return null;
            if (railingStyle === "wood-balusters") {
              const postHeight = top - base;
              return <group key={`outer-post-${index}`} position={[Math.cos(angle) * radius, base, Math.sin(angle) * radius]}>
                <mesh position={[0, postHeight / 2, 0]} castShadow><cylinderGeometry args={[0.018, 0.024, postHeight, 10]} /><meshStandardMaterial color={styleColor} roughness={0.62} /></mesh>
                <mesh position={[0, postHeight * 0.27, 0]} castShadow><sphereGeometry args={[0.036, 12, 8]} /><meshStandardMaterial color={styleColor} roughness={0.62} /></mesh>
                <mesh position={[0, postHeight * 0.74, 0]} castShadow><sphereGeometry args={[0.032, 12, 8]} /><meshStandardMaterial color={styleColor} roughness={0.62} /></mesh>
              </group>;
            }
            return <mesh key={`outer-post-${index}`} position={[Math.cos(angle) * radius, (base + top) / 2, Math.sin(angle) * radius]} castShadow>
              <cylinderGeometry args={[0.018, 0.018, top - base, 8]} />
              <meshStandardMaterial color={styleColor} metalness={metalness} roughness={roughness} />
            </mesh>;
          })}
          {railingStyle === "glass" && Array.from({ length: count }, (_, index) => {
            const progress = (index + 0.5) / count;
            if (progress > exitGapStartProgress) return null;
            const angle = -Math.PI / 2 + direction * angularSpan * progress;
            const arcWidth = outerRadius * angularSpan / count * 0.94;
            return <mesh key={`glass-panel-${index}`} position={[Math.cos(angle) * outerRadius * 0.975, height * progress + railHeight / 2, Math.sin(angle) * outerRadius * 0.975]} rotation={[0, -(angle + Math.PI / 2), 0]}>
              <boxGeometry args={[arcWidth, railHeight, 0.012]} />
              <meshPhysicalMaterial color={item.railingColor ?? "#B7DDE8"} transparent opacity={item.glassOpacity ?? 0.34} roughness={0.12} transmission={0.35} thickness={0.01} />
            </mesh>;
          })}
          {railingStyle === "solid" && Array.from({ length: count }, (_, index) => {
            const progress = (index + 0.5) / count;
            if (progress > exitGapStartProgress) return null;
            const angle = -Math.PI / 2 + direction * angularSpan * progress;
            const arcWidth = outerRadius * angularSpan / count * 0.94;
            return <mesh key={`solid-panel-${index}`} position={[Math.cos(angle) * outerRadius * 0.97, height * progress + railHeight / 2, Math.sin(angle) * outerRadius * 0.97]} rotation={[0, -(angle + Math.PI / 2), 0]} castShadow>
              <boxGeometry args={[arcWidth, railHeight, 0.075]} />
              <meshStandardMaterial color={item.railingColor ?? "#A7AAA9"} roughness={0.78} />
            </mesh>;
          })}
          <SpiralRailTube points={outerGuardPoints} thickness={railThickness} color={styleColor} metalness={metalness} roughness={roughness} />
        </>
      )}
      {item.innerRailingEnabled && (
        <>
          <SpiralRailTube points={innerRailPoints} thickness={railThickness} color={styleColor} metalness={metalness} roughness={roughness} />
          {Array.from({ length: Math.max(6, count) + 1 }, (_, index) => {
            const progress = index / Math.max(6, count);
            const angle = -Math.PI / 2 + direction * angularSpan * progress;
            const base = height * progress + 0.03;
            return <mesh key={`inner-post-${index}`} position={[Math.cos(angle) * innerRadius, base + railHeight / 2, Math.sin(angle) * innerRadius]}>
              <cylinderGeometry args={[0.014, 0.014, railHeight, 8]} />
              <meshStandardMaterial color={styleColor} metalness={metalness} roughness={roughness} />
            </mesh>;
          })}
        </>
      )}
    </group>
  );
}

interface StairStringerLayout {
  position: [number, number, number];
  quaternion: Quaternion;
  length: number;
  depth: number;
}

function stairStringers(item: SceneStructure, treads: StairTreadLayout[], height: number): StairStringerLayout[] {
  if (["spiral", "helical", "floating", "ladder", "elevator"].includes(item.stairShape ?? "straight")) return [];
  const flights = new Map<number, StairTreadLayout[]>();
  for (const tread of treads) flights.set(tread.flight, [...(flights.get(tread.flight) ?? []), tread]);
  const riserHeight = height / Math.max(1, item.stepCount ?? 12);
  return [...flights.values()].flatMap((flight) => {
    if (flight.length < 1) return [];
    const first = flight[0];
    const last = flight[flight.length - 1];
    let dx = last.x - first.x;
    let dz = last.z - first.z;
    let length = Math.hypot(dx, dz);
    if (length < 0.001) {
      dx = Math.cos(first.rotation);
      dz = -Math.sin(first.rotation);
      length = 1;
    }
    const directionX = dx / length;
    const directionZ = dz / length;
    const perpendicularX = -directionZ;
    const perpendicularZ = directionX;
    const firstSpacing = first.spacing;
    const lastSpacing = last.spacing;
    const startX = first.x - directionX * firstSpacing / 2;
    const startZ = first.z - directionZ * firstSpacing / 2;
    const endX = last.x + directionX * lastSpacing / 2;
    const endZ = last.z + directionZ * lastSpacing / 2;
    const startY = Math.max(0.04, first.top - riserHeight * 0.7);
    const endY = Math.max(0.04, last.top - riserHeight * 0.7);
    const delta = new Vector3(endX - startX, endY - startY, endZ - startZ);
    const quaternion = new Quaternion().setFromUnitVectors(new Vector3(1, 0, 0), delta.clone().normalize());
    const stringerLength = delta.length();
    const sideOffset = first.flightWidth * 0.43;
    return [-1, 1].map((side) => ({
      position: [
        (startX + endX) / 2 + perpendicularX * sideOffset * side,
        (startY + endY) / 2,
        (startZ + endZ) / 2 + perpendicularZ * sideOffset * side,
      ] as [number, number, number],
      quaternion,
      length: stringerLength,
      depth: 0.12,
    }));
  });
}

interface StairRailingPath {
  start: Vector3;
  end: Vector3;
  side: "left" | "right";
}

function stairRailingPaths(treads: StairTreadLayout[]): StairRailingPath[] {
  const flights = new Map<number, StairTreadLayout[]>();
  for (const tread of treads) flights.set(tread.flight, [...(flights.get(tread.flight) ?? []), tread]);
  return [...flights.values()].flatMap((flight) => {
    const first = flight[0];
    const last = flight[flight.length - 1];
    if (!first || !last) return [];
    let dx = last.x - first.x;
    let dz = last.z - first.z;
    let length = Math.hypot(dx, dz);
    if (length < 0.001) {
      dx = Math.cos(first.rotation);
      dz = -Math.sin(first.rotation);
      length = 1;
    }
    const ux = dx / length;
    const uz = dz / length;
    const nx = -uz;
    const nz = ux;
    const startX = first.x - ux * first.spacing / 2;
    const startZ = first.z - uz * first.spacing / 2;
    const endX = last.x + ux * last.spacing / 2;
    const endZ = last.z + uz * last.spacing / 2;
    const sideOffset = first.flightWidth / 2;
    return ([-1, 1] as const).map((side) => ({
      side: side > 0 ? "left" as const : "right" as const,
      start: new Vector3(startX + nx * sideOffset * side, first.top, startZ + nz * sideOffset * side),
      end: new Vector3(endX + nx * sideOffset * side, last.top, endZ + nz * sideOffset * side),
    }));
  });
}

function turnLandingRailingPaths(
  item: SceneStructure,
  landings: StairLandingLayout[],
  width: number,
  depth: number
): StairRailingPath[] {
  const landing = landings[0];
  if (!landing || (item.stairShape !== "l-shaped" && item.stairShape !== "u-shaped")) return [];
  const top = landing.y + 0.04;
  const right = landing.x + landing.width / 2;
  const left = landing.x - landing.width / 2;
  if (item.stairShape === "l-shaped") {
    const back = landing.z - landing.depth / 2;
    const front = landing.z + landing.depth / 2;
    return [
      { side: "right", start: new Vector3(right, top, back), end: new Vector3(right, top, front) },
      { side: "left", start: new Vector3(left, top, back), end: new Vector3(right, top, back) },
    ];
  }
  const outerRight = width / 2;
  const back = -depth / 2;
  const front = depth / 2;
  return [
    { side: "right", start: new Vector3(outerRight, top, back), end: new Vector3(outerRight, top, front) },
    { side: "left", start: new Vector3(left, top, back), end: new Vector3(outerRight, top, back) },
    { side: "right", start: new Vector3(left, top, front), end: new Vector3(outerRight, top, front) },
  ];
}

function RailingSegment({
  start,
  end,
  color,
  metalness,
  roughness,
  thickness,
}: {
  start: Vector3;
  end: Vector3;
  color: string;
  metalness: number;
  roughness: number;
  thickness: number;
}) {
  const direction = end.clone().sub(start);
  const length = direction.length();
  if (length < 0.001) return null;
  const quaternion = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction.normalize());
  return <mesh position={start.clone().add(end).multiplyScalar(0.5)} quaternion={quaternion} castShadow><cylinderGeometry args={[thickness / 2, thickness / 2, length, 8]} /><meshStandardMaterial color={color} metalness={metalness} roughness={roughness} /></mesh>;
}

function RailingPost({
  point,
  height,
  color,
  metalness,
  roughness,
  wood,
}: {
  point: Vector3;
  height: number;
  color: string;
  metalness: number;
  roughness: number;
  wood: boolean;
}) {
  return <mesh position={[point.x, point.y + height / 2, point.z]} castShadow><boxGeometry args={wood ? [0.045, height, 0.045] : [0.026, height, 0.026]} /><meshStandardMaterial color={color} metalness={metalness} roughness={roughness} /></mesh>;
}

function RailingPanel({
  start,
  end,
  height,
  thickness,
  color,
  glass,
  opacity,
}: {
  start: Vector3;
  end: Vector3;
  height: number;
  thickness: number;
  color: string;
  glass: boolean;
  opacity: number;
}) {
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const run = Math.hypot(dx, dz);
  const rise = end.y - start.y;
  const geometry = useMemo(() => {
    const shape = new Shape();
    shape.moveTo(0, 0);
    shape.lineTo(run, rise);
    shape.lineTo(run, rise + height);
    shape.lineTo(0, height);
    shape.closePath();
    const panel = new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, steps: 1 });
    panel.translate(0, 0, -thickness / 2);
    panel.computeVertexNormals();
    return panel;
  }, [run, rise, height, thickness]);
  useOwnedGeometry(geometry);
  return <mesh position={start} rotation={[0, -Math.atan2(dz, dx), 0]} castShadow receiveShadow><primitive object={geometry} attach="geometry" dispose={null} />{glass ? <meshPhysicalMaterial color={color} transparent opacity={opacity} roughness={0.12} transmission={0.32} thickness={0.012} side={DoubleSide} /> : <meshStandardMaterial color={color} roughness={0.78} side={DoubleSide} />}</mesh>;
}

function StairRailingFlight({ item, path }: { item: SceneStructure; path: StairRailingPath }) {
  if (item.outerRailingEnabled === false || (path.side === "left" ? item.leftRailingEnabled : item.rightRailingEnabled) === false) return null;
  const style = item.railingStyle ?? "vertical-metal";
  const material = item.railingMaterial ?? "stainless";
  const height = Math.max(0.7, (item.railingHeightMm ?? 900) / 1000);
  const handrailThickness = Math.max(0.025, (item.handrailThicknessMm ?? 45) / 1000);
  const spacing = Math.max(0.35, (item.balusterSpacingMm ?? 110) / 1000);
  const color = item.railingColor ?? (material === "wood" ? "#8B5E3C" : material === "concrete" ? "#A7AAA9" : material === "black-steel" ? "#252B32" : material === "glass" ? "#B7DDE8" : "#475569");
  const metalness = material === "stainless" ? 0.78 : material === "black-steel" ? 0.58 : 0.03;
  const roughness = material === "wood" ? 0.62 : material === "concrete" ? 0.84 : 0.3;
  const horizontalLength = Math.hypot(path.end.x - path.start.x, path.end.z - path.start.z);
  const postCount = Math.max(1, Math.ceil(horizontalLength / spacing));
  const at = (t: number, lift = 0) => new Vector3(
    path.start.x + (path.end.x - path.start.x) * t,
    path.start.y + (path.end.y - path.start.y) * t + lift,
    path.start.z + (path.end.z - path.start.z) * t
  );
  const glass = style === "glass" || material === "glass";
  const solidPanel = style === "solid" || material === "concrete";
  const handrailStart = at(0, height);
  const handrailEnd = at(1, height);

  return (
    <group>
      {glass || solidPanel
        ? Array.from({ length: postCount }, (_, index) => {
            const start = at(index / postCount);
            const end = at((index + 1) / postCount);
            return <RailingPanel key={`panel-${index}`} start={start} end={end} height={height} thickness={glass ? 0.018 : 0.07} color={color} glass={glass} opacity={item.glassOpacity ?? 0.34} />;
          })
        : <>
            {Array.from({ length: postCount + 1 }, (_, index) => <RailingPost key={`post-${index}`} point={at(index / postCount)} height={height} color={color} metalness={metalness} roughness={roughness} wood={style === "wood-balusters" || material === "wood"} />)}
            {(style === "horizontal-bars" || style === "cable") && Array.from({ length: 4 }, (_, railIndex) => {
              const lift = height * (railIndex + 1) / 5;
              return <RailingSegment key={`rail-${railIndex}`} start={at(0, lift)} end={at(1, lift)} color={color} metalness={metalness} roughness={roughness} thickness={style === "cable" ? 0.012 : 0.022} />;
            })}
          </>}
      <RailingSegment start={handrailStart} end={handrailEnd} color={color} metalness={metalness} roughness={roughness} thickness={handrailThickness} />
    </group>
  );
}

function StraightStairRailings({ item, treads, landings, width, depth }: { item: SceneStructure; treads: StairTreadLayout[]; landings: StairLandingLayout[]; width: number; depth: number }) {
  if (item.stairShape === "elevator") return null;
  const paths = [...stairRailingPaths(treads), ...turnLandingRailingPaths(item, landings, width, depth)];
  return <group>{paths.map((path, index) => <StairRailingFlight key={`${path.side}-${index}`} item={item} path={path} />)}</group>;
}

function ColumnMesh({ item, width, depth, height, maps }: {
  item: SceneStructure; width: number; depth: number; height: number; maps?: StairTextureMaps;
}) {
  const round = item.columnShape === "round";
  const geometry = useMemo(() => createColumnGeometry(width, height, depth, round), [width, height, depth, round]);
  useOwnedGeometry(geometry);
  return (
    <mesh position={[0, height / 2, 0]} castShadow receiveShadow>
      <primitive object={geometry} attach="geometry" dispose={null} />
      <meshStandardMaterial
        color={item.columnFinish?.colorTint ?? (maps ? "#FFFFFF" : item.fillColor ?? "#A9A69F")}
        metalness={maps ? 0.04 : item.material === "steel" ? 0.65 : 0.04}
        roughness={item.columnFinish?.roughness ?? (item.material === "steel" ? 0.36 : 0.82)}
        map={maps?.map}
        normalMap={maps?.normalMap}
        roughnessMap={maps?.roughnessMap}
      />
    </mesh>
  );
}

function StructureItemMesh({ item, textureMaps }: { item: SceneStructure; textureMaps?: StairTextureMaps }) {
  const width = Math.max(0.04, item.widthMm / 1000);
  const depth = Math.max(0.04, item.depthMm / 1000);
  const height = Math.max(0.04, item.heightMm / 1000);
  const baseY = (item.floorElevationMm + item.elevationMm) / 1000;
  const color = item.stairFinish?.colorTint ?? item.fillColor ?? (item.material === "steel" ? "#85929B" : "#A9A69F");
  const metalness = item.material === "steel" ? 0.65 : 0.04;
  const roughness = item.stairFinish?.roughness ?? (item.material === "steel" ? 0.36 : 0.82);
  const treads = item.type === "stairs" ? stairTreads(item, width, depth, height) : [];
  const landings = item.type === "stairs" ? stairLandings(item, treads, width, depth) : [];
  const stringers = item.type === "stairs" ? stairStringers(item, treads, height) : [];

  return (
    <group
      position={[item.xMm / 1000, baseY, -item.yMm / 1000]}
      rotation={[0, item.rotationRad, 0]}
      userData={{ planObjectId: item.id }}
    >
      {item.type === "column" ? (
        <ColumnMesh item={item} width={width} depth={depth} height={height} maps={textureMaps} />
      ) : item.type === "stairs" ? (
        <group>
          {item.stairShape === "elevator" ? (
            <mesh position={[0, height / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[width, height, depth]} />
              <StairSurfaceMaterial item={item} maps={textureMaps} />
            </mesh>
          ) : item.stairShape === "ladder" ? (
            <group>
              {[ -depth * 0.38, depth * 0.38 ].map((z) => (
                <mesh key={z} position={[0, height / 2, z]} rotation={[0, 0, Math.atan2(height, width)]} castShadow>
                  <boxGeometry args={[Math.hypot(width, height), 0.055, 0.055]} />
                  <StairSurfaceMaterial item={item} maps={textureMaps} />
                </mesh>
              ))}
              {Array.from({ length: Math.max(4, item.stepCount ?? 12) }, (_, index) => {
                const count = Math.max(4, item.stepCount ?? 12);
                return <mesh key={index} position={[-width / 2 + width * ((index + 1) / count), height * ((index + 1) / count), 0]} castShadow><boxGeometry args={[0.06, 0.045, depth * 0.78]} /><StairSurfaceMaterial item={item} maps={textureMaps} /></mesh>;
              })}
            </group>
          ) : item.stairShape === "spiral" || item.stairShape === "helical" ? (
            <SpiralStaircase item={item} height={height} textureMaps={textureMaps} />
          ) : (
            <>
          {stringers.map((stringer, index) => (
            <mesh key={`stringer-${index}`} position={stringer.position} quaternion={stringer.quaternion} castShadow receiveShadow>
              <boxGeometry args={[stringer.length, 0.14, stringer.depth]} />
              <StairSurfaceMaterial item={item} maps={textureMaps} />
            </mesh>
          ))}
          {treads.map((tread, index) => {
            return (
              <mesh
                key={index}
                position={[tread.x, tread.top - 0.025, tread.z]}
                rotation={[0, tread.rotation, 0]}
                castShadow
                receiveShadow
              >
                <boxGeometry args={[tread.run * 0.94, 0.05, tread.flightWidth * 0.94]} />
                <StairSurfaceMaterial item={item} maps={textureMaps} />
              </mesh>
            );
          })}
          {landings.map((landing, index) => (
            <mesh key={`landing-${index}`} position={[landing.x, landing.y, landing.z]} castShadow receiveShadow>
              <boxGeometry args={[landing.width, 0.08, landing.depth]} />
              <StairSurfaceMaterial item={item} maps={textureMaps} />
            </mesh>
          ))}
          {item.stairShape !== "open-riser" && item.stairShape !== "floating" && treads.map((tread, index) => {
            const next = treads[index + 1];
            if (!next || next.flight !== tread.flight) return null;
            const stepHeight = Math.abs(next.top - tread.top);
            const x = (tread.x + next.x) / 2;
            const z = (tread.z + next.z) / 2;
            return <mesh key={`riser-${index}`} position={[x, (tread.top + next.top) / 2, z]} rotation={[0, tread.rotation, 0]} castShadow><boxGeometry args={[0.045, stepHeight, tread.flightWidth * 0.94]} /><StairSurfaceMaterial item={item} maps={textureMaps} /></mesh>;
          })}
            </>
          )}
        </group>
      ) : (
        <mesh position={[0, height / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[width, height, depth]} />
          <meshStandardMaterial color={color} metalness={metalness} roughness={roughness} />
        </mesh>
      )}
      {item.type === "stairs" && item.stairShape !== "spiral" && item.stairShape !== "helical" && (
        <StraightStairRailings item={item} treads={treads} landings={landings} width={width} depth={depth} />
      )}
    </group>
  );
}

export function StructureScene({ items }: { items: SceneStructure[] }) {
  return (
    <group>
      {items.map((item) => (
        <StructureItem key={item.id} item={item} />
      ))}
    </group>
  );
}
