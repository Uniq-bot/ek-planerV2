"use client";

import { Component, useEffect, useMemo, useState, type ReactNode } from "react";
import { Box3, Mesh, type Group } from "three";
import type { FurnitureObject } from "@/types/objects";
import type { SceneFurniture } from "@/lib/3d/sceneModel";
import { computeFurnitureModelFit } from "@/lib/3d/assets/furnitureModelFit";
import { resolveFurnitureAsset } from "@/lib/3d/assets/furnitureAssetResolver";
import type { FurnitureAsset } from "@/lib/3d/assets/furnitureAssetTypes";

import { getFurnitureModel } from "./loadFurnitureModel";

const FURNITURE_FINISH: Record<FurnitureObject["material"], { roughness: number; metalness: number }> = {
  fabric: { roughness: 0.96, metalness: 0 },
  leather: { roughness: 0.72, metalness: 0 },
  wood: { roughness: 0.74, metalness: 0 },
  metal: { roughness: 0.36, metalness: 0.58 },
  laminate: { roughness: 0.48, metalness: 0.02 },
};

function BoxPart({
  size,
  position,
  color,
  roughness,
  metalness,
}: {
  size: [number, number, number];
  position: [number, number, number];
  color: string;
  roughness: number;
  metalness: number;
}) {
  return (
    <mesh position={position} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={roughness} metalness={metalness} />
    </mesh>
  );
}

function FurniturePlaceholder({ item }: { item: SceneFurniture }) {
  const width = Math.max(0.06, item.widthMm / 1000);
  const depth = Math.max(0.06, item.depthMm / 1000);
  const height = Math.max(0.06, item.heightMm / 1000);
  const style = FURNITURE_FINISH[item.material];
  const baseColor = item.color || "#B8B1A7";
  const base = (item.floorElevationMm + item.elevationMm) / 1000;

  return (
    <group
      position={[item.xMm / 1000, base, -item.yMm / 1000]}
      rotation={[0, item.rotationRad, 0]}
      userData={{ planObjectId: item.id }}
    >
      {item.type === "sofa" && (
        <>
          <BoxPart size={[width, height * 0.42, depth]} position={[0, height * 0.28, 0]} color={baseColor} {...style} />
          <BoxPart size={[width * 0.92, height * 0.55, depth * 0.24]} position={[0, height * 0.68, depth * 0.36]} color={baseColor} {...style} />
          <BoxPart size={[width * 0.13, height * 0.52, depth * 0.95]} position={[-width * 0.435, height * 0.43, 0]} color={baseColor} {...style} />
          <BoxPart size={[width * 0.13, height * 0.52, depth * 0.95]} position={[width * 0.435, height * 0.43, 0]} color={baseColor} {...style} />
        </>
      )}

      {item.type === "bed" && (
        <>
          <BoxPart size={[width, height * 0.32, depth]} position={[0, height * 0.2, 0]} color="#8E735B" roughness={0.78} metalness={0} />
          <BoxPart size={[width * 0.97, height * 0.38, depth * 0.94]} position={[0, height * 0.55, 0]} color={baseColor} {...style} />
          <BoxPart size={[width, height * 0.14, depth * 0.07]} position={[0, height * 0.57, depth * 0.465]} color="#866B52" roughness={0.76} metalness={0} />
          <BoxPart size={[width * 0.28, height * 0.12, depth * 0.16]} position={[-width * 0.23, height * 0.76, depth * 0.32]} color="#F6F5F1" roughness={0.95} metalness={0} />
          <BoxPart size={[width * 0.28, height * 0.12, depth * 0.16]} position={[width * 0.23, height * 0.76, depth * 0.32]} color="#F6F5F1" roughness={0.95} metalness={0} />
        </>
      )}

      {item.type === "chair" && (
        <>
          <BoxPart size={[width, height * 0.12, depth]} position={[0, height * 0.48, 0]} color={baseColor} {...style} />
          <BoxPart size={[width * 0.94, height * 0.52, depth * 0.13]} position={[0, height * 0.76, depth * 0.42]} color={baseColor} {...style} />
          {[-1, 1].map((x) =>
            [-1, 1].map((z) => (
              <BoxPart key={`${x}-${z}`} size={[0.045, height * 0.46, 0.045]} position={[x * width * 0.42, height * 0.23, z * depth * 0.42]} color="#6E6257" roughness={0.68} metalness={0} />
            ))
          )}
        </>
      )}

      {item.type === "table" && item.shape === "circle" && (
        <>
          <mesh position={[0, height - 0.035, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[Math.min(width, depth) * 0.48, Math.min(width, depth) * 0.48, 0.07, 32]} />
            <meshStandardMaterial color={baseColor} roughness={style.roughness} metalness={style.metalness} />
          </mesh>
          <mesh position={[0, height * 0.46, 0]} castShadow>
            <cylinderGeometry args={[0.055, 0.07, height * 0.88, 16]} />
            <meshStandardMaterial color="#76604A" roughness={0.72} />
          </mesh>
        </>
      )}

      {item.type === "table" && item.shape !== "circle" && (
        <>
          <BoxPart size={[width, Math.min(0.075, height * 0.12), depth]} position={[0, height * 0.91, 0]} color={baseColor} {...style} />
          {[-1, 1].map((x) =>
            [-1, 1].map((z) => (
              <BoxPart key={`${x}-${z}`} size={[0.055, height * 0.9, 0.055]} position={[x * width * 0.42, height * 0.45, z * depth * 0.42]} color="#76604A" roughness={0.72} metalness={0} />
            ))
          )}
        </>
      )}

      {(item.type === "wardrobe" || item.type === "kitchen") && (
        <>
          <BoxPart size={[width, height * (item.type === "wardrobe" ? 0.94 : 0.88), depth]} position={[0, height * 0.47, 0]} color={baseColor} {...style} />
          {item.type === "wardrobe" && (
            <BoxPart size={[0.018, height * 0.84, 0.018]} position={[0, height * 0.47, depth / 2 + 0.012]} color="#70583F" roughness={0.62} metalness={0} />
          )}
          {item.type === "kitchen" && (
            <BoxPart size={[width * 1.02, 0.055, depth * 1.02]} position={[0, height * 0.94, 0]} color="#D8D5CF" roughness={0.42} metalness={0.02} />
          )}
        </>
      )}

      {!( ["sofa", "bed", "chair", "table", "wardrobe", "kitchen"] as string[]).includes(item.type) && (
        <BoxPart size={[width, height, depth]} position={[0, height / 2, 0]} color={baseColor} {...style} />
      )}
    </group>
  );
}

function LoadedFurnitureAsset({ item, asset, scene, emitFixtureLight }: {
  item: SceneFurniture;
  asset: FurnitureAsset;
  scene: Group;
  emitFixtureLight: boolean;
}) {
  const { widthMm, heightMm, depthMm } = item;
  const fitted = useMemo(() => {
    const model = scene.clone(true);
    const rotation = asset.defaultRotation ?? [0, 0, 0];
    model.rotation.set(rotation[0], rotation[1], rotation[2]);
    model.scale.set(asset.defaultScale[0], asset.defaultScale[1], asset.defaultScale[2]);
    model.updateMatrixWorld(true);

    const bounds = new Box3().setFromObject(model);
    if (bounds.isEmpty()) throw new Error(`Furniture model "${asset.id}" has no renderable geometry.`);

    const fit = computeFurnitureModelFit({ widthMm, heightMm, depthMm }, {
      min: [bounds.min.x, bounds.min.y, bounds.min.z],
      max: [bounds.max.x, bounds.max.y, bounds.max.z],
    });

    model.traverse((object) => {
      if (object instanceof Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });

    return { model, ...fit };
  }, [asset, depthMm, heightMm, scene, widthMm]);

  const base = (item.floorElevationMm + item.elevationMm) / 1000;
  const light = emitFixtureLight ? asset.fixtureLight : undefined;
  return (
    <group
      position={[item.xMm / 1000, base, -item.yMm / 1000]}
      rotation={[0, item.rotationRad, 0]}
      userData={{ planObjectId: item.id, furnitureAssetId: asset.id }}
    >
      <group position={fitted.position} scale={fitted.scale}>
        {/* GLTFLoader caches the source scene; clones share its geometry/materials. */}
        <primitive object={fitted.model} dispose={null} />
      </group>
      {light && (
        <pointLight position={[0, -0.04, 0]} color={light.color}
          intensity={light.intensity} distance={light.distance} decay={2} />
      )}
    </group>
  );
}

interface FurnitureAssetErrorBoundaryProps {
  item: SceneFurniture;
  children: ReactNode;
}

interface FurnitureAssetErrorBoundaryState {
  hasError: boolean;
}

class FurnitureAssetErrorBoundary extends Component<
  FurnitureAssetErrorBoundaryProps,
  FurnitureAssetErrorBoundaryState
> {
  state: FurnitureAssetErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): FurnitureAssetErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    console.warn(`Furniture asset failed for "${this.props.item.name}"; using placeholder geometry.`, error);
  }

  render() {
    return this.state.hasError ? <FurniturePlaceholder item={this.props.item} /> : this.props.children;
  }
}

function DownloadedFurnitureAsset({ item, asset, emitFixtureLight }: {
  item: SceneFurniture;
  asset: FurnitureAsset;
  emitFixtureLight: boolean;
}) {
  const [scene, setScene] = useState<Group | null>(null);
  const path = asset.modelPath;
  useEffect(() => {
    let mounted = true;
    void getFurnitureModel(path).then(({ scene }) => {
      if (mounted) setScene(scene);
    }, (error: unknown) => {
      if (mounted) console.warn(`Could not load furniture asset "${path}"; using placeholder geometry.`, error);
    });
    return () => { mounted = false; };
  }, [path]);
  if (!scene) return <FurniturePlaceholder item={item} />;
  return <LoadedFurnitureAsset item={item} asset={asset} scene={scene} emitFixtureLight={emitFixtureLight} />;
}

function FurnitureItem({ item, emitFixtureLight }: { item: SceneFurniture; emitFixtureLight: boolean }) {
  const asset = resolveFurnitureAsset(item);
  if (!asset) return <FurniturePlaceholder item={item} />;
  return (
    <FurnitureAssetErrorBoundary key={asset.modelPath} item={item}>
      <DownloadedFurnitureAsset item={item} asset={asset} emitFixtureLight={emitFixtureLight} />
    </FurnitureAssetErrorBoundary>
  );
}

export function FurnitureScene({ items, emitFixtureLights = true }: { items: SceneFurniture[]; emitFixtureLights?: boolean }) {
  return (
    <group>
      {items.map((item) => <FurnitureItem key={item.id} item={item} emitFixtureLight={emitFixtureLights} />)}
    </group>
  );
}
